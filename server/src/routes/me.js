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

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

router.get('/shifts', async (req, res) => {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) return res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });

  const { rows } = await query(
    `SELECT s.shift_id, s.shift_date, to_char(s.start_time, 'HH24:MI') AS start_time,
            s.vehicle_type, s.shift_description, s.shift_status,
            si.site_name, si.site_address, t.registration_number AS truck_rego, t.truck_name,
            t.truck_notes,                                  -- shown as "About truck"
            (a.assigned_at > d.shifts_seen_at) AS is_new    -- put on it since you last looked
       FROM shift_assignments a
       JOIN drivers d ON d.driver_id = a.driver_id
       JOIN shifts s  ON s.shift_id = a.shift_id
       JOIN sites si  ON si.site_id = s.site_id
       LEFT JOIN trucks t ON t.truck_id = a.truck_id
      WHERE a.driver_id = $1 AND a.assignment_status = 'active'
        AND s.shift_status <> 'cancelled'
        AND s.shift_date BETWEEN $2 AND $3
      ORDER BY s.shift_date, s.start_time`,
    [req.user.driverId, from.data, to.data]
  );
  res.json(rows);
});

// GET /api/me/notifications   How many new shifts you haven't looked at yet (for the menu badge)
router.get('/notifications', async (req, res) => {
  const { rows } = await query(
    `SELECT count(*)::int AS new_shifts
       FROM shift_assignments a
       JOIN drivers d ON d.driver_id = a.driver_id
       JOIN shifts s  ON s.shift_id = a.shift_id
      WHERE a.driver_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
        AND a.assigned_at > d.shifts_seen_at
        AND s.shift_date >= (now() AT TIME ZONE 'Australia/Brisbane')::date`,
    [req.user.driverId]);
  res.json({ newShifts: rows[0].new_shifts });
});

// POST /api/me/shifts/seen   The driver has looked at My shifts: clear the "new" marks
router.post('/shifts/seen', async (req, res) => {
  await query('UPDATE drivers SET shifts_seen_at = now() WHERE driver_id = $1', [req.user.driverId]);
  res.status(204).end();
});

router.get('/availability', async (req, res) => {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) return res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });

  const { rows } = await query(
    `SELECT available_date, availability_status, notes FROM driver_availability
      WHERE driver_id = $1 AND available_date BETWEEN $2 AND $3
      ORDER BY available_date`,
    [req.user.driverId, from.data, to.data]
  );
  res.json(rows);
});

const availabilitySchema = z.object({
  days: z.array(z.object({
    date: isoDate,
    status: z.enum(['available', 'unavailable']).nullable(),
    notes: z.string().trim().max(200).optional().or(z.literal('')),
  })).min(1).max(31),
});

router.put('/availability', async (req, res) => {
  const parsed = availabilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please check the days' });

  const saved = [];
  const blocked = [];
  for (const day of parsed.data.days) {
    // Days off from approved leave can only be changed by cancelling the leave
    const onLeave = await query(
      'SELECT 1 FROM driver_availability WHERE driver_id = $1 AND available_date = $2 AND leave_id IS NOT NULL',
      [req.user.driverId, day.date]);
    if (onLeave.rowCount) { if (day.status !== 'unavailable') blocked.push(day.date); continue; }

    if (day.status === null) {
      await query('DELETE FROM driver_availability WHERE driver_id = $1 AND available_date = $2', [req.user.driverId, day.date]);
      continue;
    }
    if (day.status === 'unavailable') {
      const onShift = await query(
        `SELECT 1 FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
          WHERE a.driver_id = $1 AND a.assignment_status = 'active'
            AND s.shift_status <> 'cancelled' AND s.shift_date = $2`,
        [req.user.driverId, day.date]);
      if (onShift.rowCount) { blocked.push(day.date); continue; }
    }
    await query(
      `INSERT INTO driver_availability (driver_id, available_date, availability_status, notes)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (driver_id, available_date)
       DO UPDATE SET availability_status = EXCLUDED.availability_status, notes = EXCLUDED.notes`,
      [req.user.driverId, day.date, day.status, day.notes || null]);
    saved.push(day.date);
  }

  res.json({
    saved,
    blocked,
    message: blocked.length ? 'Some days were not changed because you have a shift or approved leave then. Ask your contractor.' : 'Saved',
  });
});

export default router;
