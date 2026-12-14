import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const profileSql = `
  SELECT c.contractor_id, c.company_name, c.trading_name, c.abn, c.acn, c.gst_registered,
         c.business_address, u.full_name, u.email, u.phone,
         (SELECT driver_id FROM drivers d WHERE d.user_id = c.user_id) AS own_driver_id
    FROM contractors c JOIN users u ON u.user_id = c.user_id
   WHERE c.contractor_id = $1`;

// GET /api/contractor/profile
router.get('/profile', async (req, res) => {
  const { rows } = await query(profileSql, [req.user.contractorId]);
  res.json(rows[0]);
});

const optional = (max) => z.string().trim().max(max).optional().or(z.literal(''));

const profileSchema = z.object({
  companyName: z.string().trim().min(2).max(150),
  tradingName: optional(150),
  acn: z.string().trim().transform(s => s.replace(/\s/g, '')).pipe(z.string().regex(/^[0-9]{9}$/)).optional().or(z.literal('')),
  gstRegistered: z.boolean(),
  businessAddress: optional(300),
  fullName: z.string().trim().min(2).max(100),
  phone: optional(20),
});

// PATCH /api/contractor/profile  (ABN and email are changed by the admin only)
router.patch('/profile', async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  await query(
    `UPDATE contractors SET company_name = $1, trading_name = $2, acn = $3,
            gst_registered = $4, business_address = $5
      WHERE contractor_id = $6`,
    [d.companyName, d.tradingName || null, d.acn || null, d.gstRegistered, d.businessAddress || null, req.user.contractorId]
  );
  await query(
    `UPDATE users SET full_name = $1, phone = $2, updated_at = now() WHERE user_id = $3`,
    [d.fullName, d.phone || null, req.user.userId]
  );
  const { rows } = await query(profileSql, [req.user.contractorId]);
  res.json(rows[0]);
});

// ---------- NEW in Step 5i ----------

// POST /api/contractor/owner-driver  - "I also drive"
router.post('/owner-driver', async (req, res) => {
  try {
    const { rows } = await query(
      `INSERT INTO drivers (user_id, contractor_id, is_owner_driver, joining_date)
       VALUES ($1, $2, true, CURRENT_DATE) RETURNING driver_id`,
      [req.user.userId, req.user.contractorId]
    );
    res.status(201).json({
      driverId: rows[0].driver_id,
      message: 'You can now be put on shifts. Sign in again to see your own driving pages.',
    });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You are already set up as a driver' });
    throw err;
  }
});

export default router;