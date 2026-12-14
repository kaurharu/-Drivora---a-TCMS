import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 8 * 60 * 60 * 1000, // 8 hours, same as JWT_EXPIRES_IN
};

// Builds the wristband: who you are and which company/driver record is yours
async function issueToken(res, user) {
  const c = await query('SELECT contractor_id FROM contractors WHERE user_id = $1', [user.user_id]);
  const d = await query('SELECT driver_id, contractor_id FROM drivers WHERE user_id = $1', [user.user_id]);
  const payload = {
    userId: user.user_id,
    role: user.role,
    name: user.full_name,
    mustChangePassword: user.must_change_password,
    contractorId: c.rows[0]?.contractor_id ?? d.rows[0]?.contractor_id ?? null,
    driverId: d.rows[0]?.driver_id ?? null, // also set for an owner-driver contractor
  };
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.cookie('token', token, cookieOptions);
  return payload;
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
  role: z.enum(['admin', 'contractor', 'driver']),
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter email, password and role' });
  const { email, password, role } = parsed.data;

  const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  // Same message for every failure, so nobody can guess which emails exist
  const ok = user && user.role === role && (await bcrypt.compare(password, user.password_hash));
  if (!ok) return res.status(401).json({ message: 'Email or password is incorrect' });
  if (user.account_status !== 'active') return res.status(403).json({ message: 'This account is inactive' });

  await query('UPDATE users SET last_login = now() WHERE user_id = $1', [user.user_id]);
  res.json(await issueToken(res, user));
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token', { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

// GET /api/auth/me  - "who am I?" for the website after a page refresh
router.get('/me', requireAuth, (req, res) => res.json(req.user));

const changeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).regex(/[A-Za-z]/).regex(/[0-9]/),
});

// POST /api/auth/change-password
router.post('/change-password', requireAuth, async (req, res) => {
  const parsed = changeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'New password needs 8+ characters, with a letter and a number' });
  const { currentPassword, newPassword } = parsed.data;

  const { rows } = await query('SELECT * FROM users WHERE user_id = $1', [req.user.userId]);
  const user = rows[0];
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    return res.status(401).json({ message: 'Current password is incorrect' });
  }
  if (currentPassword === newPassword) return res.status(400).json({ message: 'Choose a different password' });

  const hash = await bcrypt.hash(newPassword, Number(process.env.BCRYPT_COST) || 12);
  const updated = await query(
    `UPDATE users SET password_hash = $1, must_change_password = false, updated_at = now()
     WHERE user_id = $2 RETURNING *`,
    [hash, user.user_id]
  );
  res.json(await issueToken(res, updated.rows[0])); // fresh wristband without the "must change" flag
});

export default router;