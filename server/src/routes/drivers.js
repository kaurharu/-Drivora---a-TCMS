import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const driverSql = `
  SELECT d.driver_id, d.is_owner_driver, d.driver_status, d.joining_date, d.regular_truck_id,
         t.registration_number AS regular_truck_rego,
         d.licence_number, d.licence_state, d.licence_class, d.licence_expiry,
         u.user_id, u.full_name, u.email, u.phone, u.last_login, u.photo
    FROM drivers d
    JOIN users u ON u.user_id = d.user_id
    LEFT JOIN trucks t ON t.truck_id = d.regular_truck_id`;

router.get('/', async (req, res) => {
  const status = ['active', 'inactive'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `${driverSql} WHERE d.contractor_id = $1 AND ($2::text IS NULL OR d.driver_status = $2)
     ORDER BY d.is_owner_driver DESC, u.full_name`,
    [req.user.contractorId, status]
  );
  res.json(rows);
});

// One driver, with everything the contractor needs on the detail page:
// emergency contact, licence countdown and their inductions
router.get('/:id', async (req, res) => {
  const { rows } = await query(
    `SELECT x.*, d.emergency_name, d.emergency_relationship, d.emergency_phone,
            (d.licence_expiry - (now() AT TIME ZONE 'Australia/Brisbane')::date) AS licence_days_left,
            COALESCE((
              SELECT json_agg(json_build_object(
                       'inductionId', i.induction_id, 'name', i.induction_name,
                       'completedOn', i.completed_on, 'expiresOn', i.expires_on,
                       'daysLeft', i.expires_on - (now() AT TIME ZONE 'Australia/Brisbane')::date)
                     ORDER BY i.expires_on NULLS LAST)
                FROM driver_inductions i WHERE i.driver_id = d.driver_id), '[]') AS inductions
       FROM (${driverSql} WHERE d.driver_id = $1 AND d.contractor_id = $2) x
       JOIN drivers d ON d.driver_id = x.driver_id`,
    [Number(req.params.id), req.user.contractorId]);
  if (!rows[0]) return res.status(404).json({ message: 'Driver not found' });
  res.json(rows[0]);
});

const newDriverSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  regularTruckId: z.number().int().optional(),
  startingPassword: z.string().min(8).regex(/[A-Za-z]/).regex(/[0-9]/),
});

router.post('/', async (req, res) => {
  const parsed = newDriverSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;

  if (d.regularTruckId) {
    const t = await query('SELECT 1 FROM trucks WHERE truck_id = $1 AND contractor_id = $2', [d.regularTruckId, req.user.contractorId]);
    if (!t.rowCount) return res.status(400).json({ message: 'Truck not found' });
  }

  const hash = await bcrypt.hash(d.startingPassword, Number(process.env.BCRYPT_COST) || 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const u = await client.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'driver') RETURNING user_id`,
      [d.fullName, d.email, d.phone || null, hash]
    );
    const dr = await client.query(
      `INSERT INTO drivers (user_id, contractor_id, joining_date, regular_truck_id)
       VALUES ($1, $2, $3, $4) RETURNING driver_id`,
      [u.rows[0].user_id, req.user.contractorId, d.joiningDate || null, d.regularTruckId ?? null]
    );
    const company = await client.query(
      'SELECT COALESCE(trading_name, company_name) AS name FROM contractors WHERE contractor_id = $1',
      [req.user.contractorId]
    );
    await client.query('COMMIT');

    const firstName = d.fullName.split(' ')[0];
    const inviteMessage =
      `Hi ${firstName}, ${company.rows[0].name} has added you to Drivora.\n` +
      `Sign in at ${process.env.CLIENT_ORIGIN} as a Driver.\n` +
      `Email: ${d.email}\nStarting password: ${d.startingPassword}\n` +
      `You'll be asked to choose your own password the first time you sign in.`;

    res.status(201).json({ driverId: dr.rows[0].driver_id, email: d.email, inviteMessage });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(409).json({ message: 'That email is already registered' });
    throw err;
  } finally {
    client.release();
  }
});

router.patch('/:id/status', async (req, res) => {
  const status = req.body?.status;
  if (!['active', 'inactive'].includes(status)) return res.status(400).json({ message: 'Status must be active or inactive' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const d = await client.query(
      `UPDATE drivers SET driver_status = $1
        WHERE driver_id = $2 AND contractor_id = $3 AND is_owner_driver = false
        RETURNING user_id`,
      [status, Number(req.params.id), req.user.contractorId]
    );
    if (!d.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Driver not found' }); }
    await client.query('UPDATE users SET account_status = $1, updated_at = now() WHERE user_id = $2', [status, d.rows[0].user_id]);
    await client.query('COMMIT');
    res.json({ driverId: Number(req.params.id), status });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
