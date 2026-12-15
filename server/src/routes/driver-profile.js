import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();

function requireDriver(req, res, next) {
  if (!req.user?.driverId) return res.status(403).json({ message: 'Only drivers can use this' });
  next();
}
router.use(requireAuth, requirePasswordChanged, requireDriver);

const profileSql = `
  SELECT d.driver_id, d.is_owner_driver, d.joining_date, u.full_name, u.email, u.phone,
         d.abn, d.home_address, d.emergency_name, d.emergency_relationship, d.emergency_phone,
         d.licence_number, d.licence_state, d.licence_class, d.licence_expiry,
         (d.licence_expiry - (now() AT TIME ZONE 'Australia/Brisbane')::date) AS licence_days_left,
         d.own_company_name, d.own_company_acn, d.own_company_abn, d.use_company_on_invoice,
         COALESCE(c.trading_name, c.company_name) AS contractor_name,
         c.company_name AS contractor_company, c.abn AS contractor_abn, c.acn AS contractor_acn,
         c.business_address AS contractor_address,
         t.registration_number AS regular_truck_rego
    FROM drivers d
    JOIN users u ON u.user_id = d.user_id
    JOIN contractors c ON c.contractor_id = d.contractor_id
    LEFT JOIN trucks t ON t.truck_id = d.regular_truck_id
   WHERE d.driver_id = $1`;

// GET /api/me/driver-profile
router.get('/', async (req, res) => {
  const { rows } = await query(profileSql, [req.user.driverId]);
  res.json(rows[0]);
});

const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const digits = (n) => z.string().trim().transform(s => s.replace(/\s/g, '')).pipe(z.string().regex(new RegExp(`^[0-9]{${n}}$`))).optional().or(z.literal(''));
const blank = (v) => (v === '' || v === undefined ? null : v);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const schema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: opt(20),
  abn: digits(11),
  homeAddress: opt(300),
  emergencyName: opt(100),
  emergencyRelationship: opt(50),
  emergencyPhone: opt(20),
  licenceNumber: opt(20),
  licenceState: z.enum(['QLD', 'NSW', 'VIC', 'SA', 'WA', 'TAS', 'NT', 'ACT']).optional().or(z.literal('')),
  licenceClass: z.enum(['C', 'LR', 'MR', 'HR', 'HC', 'MC']).optional().or(z.literal('')),
  licenceExpiry: isoDate.optional().or(z.literal('')),
  ownCompanyName: opt(150),
  ownCompanyAcn: digits(9),
  ownCompanyAbn: digits(11),
  useCompanyOnInvoice: z.boolean().default(false),
}).refine(d => !d.useCompanyOnInvoice || (d.ownCompanyName && d.ownCompanyAbn), {
  message: 'Add your company name and ABN to use it on invoices',
  path: ['useCompanyOnInvoice'],
});

// PATCH /api/me/driver-profile
router.patch('/', async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  await query(
    `UPDATE drivers SET abn = $1, home_address = $2, emergency_name = $3, emergency_relationship = $4,
            emergency_phone = $5, licence_number = $6, licence_state = $7, licence_class = $8,
            licence_expiry = $9, own_company_name = $10, own_company_acn = $11, own_company_abn = $12,
            use_company_on_invoice = $13
      WHERE driver_id = $14`,
    [blank(d.abn), blank(d.homeAddress), blank(d.emergencyName), blank(d.emergencyRelationship),
     blank(d.emergencyPhone), blank(d.licenceNumber), blank(d.licenceState), blank(d.licenceClass),
     blank(d.licenceExpiry), blank(d.ownCompanyName), blank(d.ownCompanyAcn), blank(d.ownCompanyAbn),
     d.useCompanyOnInvoice, req.user.driverId]);
  await query('UPDATE users SET full_name = $1, phone = $2, updated_at = now() WHERE user_id = $3',
    [d.fullName, blank(d.phone), req.user.userId]);
  const { rows } = await query(profileSql, [req.user.driverId]);
  res.json(rows[0]);
});

// ---------- NEW: inductions ----------

// Days left is worked out in SQL, so "expiring soon" uses Brisbane's date, not the server's
const inductionSql = `
  SELECT induction_id, induction_name, completed_on, expires_on,
         (expires_on - (now() AT TIME ZONE 'Australia/Brisbane')::date) AS days_left
    FROM driver_inductions`;

// GET /api/me/driver-profile/inductions
router.get('/inductions', async (req, res) => {
  const { rows } = await query(`${inductionSql} WHERE driver_id = $1 ORDER BY expires_on NULLS LAST, induction_name`,
    [req.user.driverId]);
  res.json(rows);
});

const inductionSchema = z.object({
  inductionName: z.string().trim().min(2).max(150),
  completedOn: isoDate.optional().or(z.literal('')),
  expiresOn: isoDate.optional().or(z.literal('')),
}).refine(d => !d.completedOn || !d.expiresOn || d.expiresOn >= d.completedOn, {
  message: 'Expiry date must be after the completed date',
  path: ['expiresOn'],
});

// POST /api/me/driver-profile/inductions
router.post('/inductions', async (req, res) => {
  const parsed = inductionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const d = parsed.data;
  const { rows } = await query(
    `INSERT INTO driver_inductions (driver_id, induction_name, completed_on, expires_on)
     VALUES ($1, $2, $3, $4) RETURNING induction_id`,
    [req.user.driverId, d.inductionName, blank(d.completedOn), blank(d.expiresOn)]);
  const added = await query(`${inductionSql} WHERE induction_id = $1`, [rows[0].induction_id]);
  res.status(201).json(added.rows[0]);
});

// DELETE /api/me/driver-profile/inductions/:id
router.delete('/inductions/:id', async (req, res) => {
  const result = await query('DELETE FROM driver_inductions WHERE induction_id = $1 AND driver_id = $2',
    [Number(req.params.id), req.user.driverId]);
  if (!result.rowCount) return res.status(404).json({ message: 'Induction not found' });
  res.status(204).end();
});

export default router;
