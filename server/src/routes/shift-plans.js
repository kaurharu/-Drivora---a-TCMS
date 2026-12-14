import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const repeatSchema = z.object({
  siteId: z.number().int(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  vehicleType: z.string().trim().max(30).optional().or(z.literal('')),
  requiredDrivers: z.number().int().min(1).max(20).default(1),
  shiftDescription: z.string().trim().max(500).optional().or(z.literal('')),
  dates: z.array(isoDate).min(1).max(31),   // e.g. Mon to Fri of a week
});

// POST /api/shifts/repeat  - same shift on several days, one series
router.post('/repeat', async (req, res) => {
  const parsed = repeatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  const site = await query(`SELECT 1 FROM sites WHERE site_id = $1 AND contractor_id = $2 AND status = 'active'`,
    [d.siteId, req.user.contractorId]);
  if (!site.rowCount) return res.status(400).json({ message: 'Site not found' });

  // unnest() turns the list of dates into rows, so one INSERT makes them all
  const { rows } = await query(
    `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type,
                         required_drivers, shift_description, series_id)
     SELECT $1, $2, day::date, $3, $4, $5, $6, gen_random_uuid()::uuid
       FROM (SELECT DISTINCT unnest($7::date[]) AS day) days
     RETURNING shift_id, shift_date`,
    [req.user.contractorId, d.siteId, d.startTime, d.vehicleType || null,
     d.requiredDrivers, d.shiftDescription || null, d.dates]
  );
  // Give every new shift the same series id
  const ids = rows.map(r => r.shift_id);
  await query(`UPDATE shifts SET series_id = (SELECT series_id FROM shifts WHERE shift_id = $1) WHERE shift_id = ANY($2)`,
    [ids[0], ids]);
  res.status(201).json({ created: rows.length, shifts: rows });
});

const copySchema = z.object({
  fromWeekStart: isoDate,   // a Monday, e.g. "2026-12-14"
  toWeekStart: isoDate,     // e.g. "2026-12-21"
});

// POST /api/shifts/copy-week  - copies shifts only; drivers are allocated again,
// because availability can change from week to week
router.post('/copy-week', async (req, res) => {
  const parsed = copySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose the week to copy from and to' });
  const { fromWeekStart, toWeekStart } = parsed.data;
  if (fromWeekStart === toWeekStart) return res.status(400).json({ message: 'Choose a different week' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT count(*)::int AS n FROM shifts
        WHERE contractor_id = $1 AND shift_status <> 'cancelled'
          AND shift_date BETWEEN $2::date AND $2::date + 6`,
      [req.user.contractorId, toWeekStart]);
    if (existing.rows[0].n > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'That week already has shifts. Clear it first or add shifts one by one.' });
    }
    const { rows } = await client.query(
      `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type,
                           required_drivers, shift_description, series_id)
       SELECT contractor_id, site_id, shift_date + ($3::date - $2::date), start_time, vehicle_type,
              required_drivers, shift_description, $4::uuid
         FROM shifts
        WHERE contractor_id = $1 AND shift_status <> 'cancelled'
          AND shift_date BETWEEN $2::date AND $2::date + 6
       RETURNING shift_id, shift_date`,
      [req.user.contractorId, fromWeekStart, toWeekStart, crypto.randomUUID()]
    );
    await client.query('COMMIT');
    res.status(201).json({ created: rows.length, shifts: rows });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;