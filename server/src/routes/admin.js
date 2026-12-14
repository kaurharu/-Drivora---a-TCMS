import bcrypt from 'bcryptjs';
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
// Every route in this file: logged in + admin + password already changed
router.use(requireAuth, requireRole('admin'), requirePasswordChanged);

// Temporary password like "k78p-29xb-La4q", shown to the admin once
export function makeTempPassword() {
  const raw = crypto.randomBytes(9).toString('base64url').slice(0, 12);
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

const listSql = `
  SELECT c.contractor_id, c.company_name, c.trading_name, c.abn, c.acn, c.gst_registered,
         c.business_address, u.user_id, u.full_name, u.email, u.phone, u.account_status, u.last_login
    FROM contractors c JOIN users u ON u.user_id = c.user_id`;

// GET /api/admin/contractors?status=active
router.get('/contractors', async (req, res) => {
  const status = ['active', 'inactive'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `${listSql} WHERE ($1::text IS NULL OR u.account_status = $1) ORDER BY c.company_name`,
    [status]
  );
  res.json(rows);
});

// GET /api/admin/contractors/:id
router.get('/contractors/:id', async (req, res) => {
  const { rows } = await query(`${listSql} WHERE c.contractor_id = $1`, [Number(req.params.id)]);
  if (!rows[0]) return res.status(404).json({ message: 'Contractor not found' });
  res.json(rows[0]);
});

const digits = (n) => z.string().trim().transform(s => s.replace(/\s/g, '')).pipe(z.string().regex(new RegExp(`^[0-9]{${n}}$`)));

const contractorSchema = z.object({
  companyName: z.string().trim().min(2).max(150),
  tradingName: z.string().trim().max(150).optional().or(z.literal('')),
  abn: digits(11),
  acn: digits(9).optional().or(z.literal('')),
  gstRegistered: z.boolean().default(false),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
});

// POST /api/admin/contractors
router.post('/contractors', async (req, res) => {
  const parsed = contractorSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  const tempPassword = makeTempPassword();
  const hash = await bcrypt.hash(tempPassword, Number(process.env.BCRYPT_COST) || 12);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const u = await client.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'contractor') RETURNING user_id`,
      [d.fullName, d.email, d.phone || null, hash]
    );
    const c = await client.query(
      `INSERT INTO contractors (user_id, company_name, trading_name, abn, acn, gst_registered)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING contractor_id`,
      [u.rows[0].user_id, d.companyName, d.tradingName || null, d.abn, d.acn || null, d.gstRegistered]
    );
    await client.query('COMMIT');
    res.status(201).json({ contractorId: c.rows[0].contractor_id, email: d.email, tempPassword });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') { // Postgres code for "already exists"
      const field = err.constraint?.includes('abn') ? 'ABN' : 'email';
      return res.status(409).json({ message: `That ${field} is already registered` });
    }
    throw err;
  } finally {
    client.release();
  }
});

// ---------- NEW in Step 4c ----------

// PATCH /api/admin/contractors/:id/status   body: { "status": "inactive" }
router.patch('/contractors/:id/status', async (req, res) => {
  const status = req.body?.status;
  if (!['active', 'inactive'].includes(status)) return res.status(400).json({ message: 'Status must be active or inactive' });
  const { rows } = await query(
    `UPDATE users SET account_status = $1, updated_at = now()
      WHERE user_id = (SELECT user_id FROM contractors WHERE contractor_id = $2)
      RETURNING account_status`,
    [status, Number(req.params.id)]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Contractor not found' });
  res.json({ contractorId: Number(req.params.id), status: rows[0].account_status });
});

// POST /api/admin/contractors/:id/reset-password
router.post('/contractors/:id/reset-password', async (req, res) => {
  const tempPassword = makeTempPassword();
  const hash = await bcrypt.hash(tempPassword, Number(process.env.BCRYPT_COST) || 12);
  const { rows } = await query(
    `UPDATE users SET password_hash = $1, must_change_password = true, updated_at = now()
      WHERE user_id = (SELECT user_id FROM contractors WHERE contractor_id = $2)
      RETURNING email`,
    [hash, Number(req.params.id)]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Contractor not found' });
  res.json({ email: rows[0].email, tempPassword });
});

export default router;