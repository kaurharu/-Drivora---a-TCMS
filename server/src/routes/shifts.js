import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';
import { allocationProblem, refreshStatus } from '../shift-rules.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const shiftSql = `
  SELECT s.shift_id, s.shift_date, to_char(s.start_time, 'HH24:MI') AS start_time,
         s.vehicle_type, s.required_drivers, s.shift_description, s.shift_status, s.series_id,
         s.site_id, si.site_name,
         COALESCE(json_agg(json_build_object(
             'assignmentId', a.shift_assignment_id, 'driverId', a.driver_id,
             'driverName', u.full_name, 'truckId', a.truck_id, 'truckRego', t.registration_number
           ) ORDER BY u.full_name) FILTER (WHERE a.shift_assignment_id IS NOT NULL), '[]') AS drivers
    FROM shifts s
    JOIN sites si ON si.site_id = s.site_id
    LEFT JOIN shift_assignments a ON a.shift_id = s.shift_id AND a.assignment_status = 'active'
    LEFT JOIN drivers d ON d.driver_id = a.driver_id
    LEFT JOIN users u ON u.user_id = d.user_id
    LEFT JOIN trucks t ON t.truck_id = a.truck_id`;

async function getShift(shiftId, contractorId) {
  const { rows } = await query(
    `${shiftSql} WHERE s.shift_id = $1 AND s.contractor_id = $2 GROUP BY s.shift_id, si.site_name`,
    [shiftId, contractorId]);
  return rows[0];
}

// GET /api/shifts?from=...&to=...   (a week of shifts)
router.get('/', async (req, res) => {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) return res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });

  const { rows } = await query(
    `${shiftSql}
      WHERE s.contractor_id = $1 AND s.shift_date BETWEEN $2 AND $3
      GROUP BY s.shift_id, si.site_name
      ORDER BY s.shift_date, s.start_time`,
    [req.user.contractorId, from.data, to.data]);
  res.json(rows);
});

const shiftSchema = z.object({
  siteId: z.number().int(),
  shiftDate: isoDate,
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  vehicleType: z.string().trim().max(30).optional().or(z.literal('')),
  requiredDrivers: z.number().int().min(1).max(20).default(1),
  shiftDescription: z.string().trim().max(500).optional().or(z.literal('')),
  // Optional: put someone on it straight away
  driverId: z.number().int().optional(),
  truckId: z.number().int().optional(),
});

async function siteIsOurs(siteId, contractorId) {
  const site = await query(`SELECT 1 FROM sites WHERE site_id = $1 AND contractor_id = $2 AND status = 'active'`,
    [siteId, contractorId]);
  return site.rowCount > 0;
}

// POST /api/shifts   (one shift, optionally with a driver and truck)
router.post('/', async (req, res) => {
  const parsed = shiftSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  const cid = req.user.contractorId;
  if (!(await siteIsOurs(d.siteId, cid))) return res.status(400).json({ message: 'Site not found' });
  if (d.truckId && !d.driverId) return res.status(400).json({ message: 'Choose a driver for the truck' });

  // Check the driver BEFORE saving anything, so a problem doesn't leave half a shift behind
  if (d.driverId) {
    const problem = await allocationProblem(pool, { contractorId: cid, driverId: d.driverId, truckId: d.truckId, date: d.shiftDate });
    if (problem) return res.status(409).json({ message: problem });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type, required_drivers, shift_description)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING shift_id`,
      [cid, d.siteId, d.shiftDate, d.startTime, d.vehicleType || null, d.requiredDrivers, d.shiftDescription || null]);
    const shiftId = rows[0].shift_id;
    if (d.driverId) {
      await client.query(`INSERT INTO shift_assignments (shift_id, driver_id, truck_id) VALUES ($1, $2, $3)`,
        [shiftId, d.driverId, d.truckId ?? null]);
      await refreshStatus(client, shiftId);
    }
    await client.query('COMMIT');
    res.status(201).json({ shiftId });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

router.get('/:id', async (req, res) => {
  const shift = await getShift(Number(req.params.id), req.user.contractorId);
  if (!shift) return res.status(404).json({ message: 'Shift not found' });
  res.json(shift);
});

// PATCH /api/shifts/:id   (edit an existing shift)
const editSchema = shiftSchema.omit({ driverId: true, truckId: true });

router.patch('/:id', async (req, res) => {
  const parsed = editSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  const cid = req.user.contractorId;
  const shiftId = Number(req.params.id);

  const shift = await getShift(shiftId, cid);
  if (!shift) return res.status(404).json({ message: 'Shift not found' });
  if (shift.shift_status === 'cancelled') return res.status(409).json({ message: 'This shift is cancelled. Remove it and add a new one.' });
  if (!(await siteIsOurs(d.siteId, cid))) return res.status(400).json({ message: 'Site not found' });
  if (d.requiredDrivers < shift.drivers.length) {
    return res.status(409).json({ message: `${shift.drivers.length} drivers are already on this shift. Remove one first.` });
  }

  // Moving to another day? Everyone already on it must still be free on the new day.
  if (d.shiftDate !== shift.shift_date) {
    for (const a of shift.drivers) {
      const problem = await allocationProblem(pool, {
        contractorId: cid, driverId: a.driverId, truckId: a.truckId, date: d.shiftDate, excludeShiftId: shiftId,
      });
      if (problem) return res.status(409).json({ message: `Can't move it: ${problem}` });
    }
  }

  await query(
    `UPDATE shifts SET site_id = $1, shift_date = $2, start_time = $3, vehicle_type = $4,
            required_drivers = $5, shift_description = $6
      WHERE shift_id = $7 AND contractor_id = $8`,
    [d.siteId, d.shiftDate, d.startTime, d.vehicleType || null, d.requiredDrivers, d.shiftDescription || null, shiftId, cid]);
  await refreshStatus(pool, shiftId);
  res.json(await getShift(shiftId, cid));
});

// PATCH /api/shifts/:id/cancel   (keep it, but mark it cancelled)
router.patch('/:id/cancel', async (req, res) => {
  const { rows } = await query(
    `UPDATE shifts SET shift_status = 'cancelled'
      WHERE shift_id = $1 AND contractor_id = $2 AND shift_status <> 'completed'
      RETURNING shift_id, shift_status`,
    [Number(req.params.id), req.user.contractorId]);
  if (!rows[0]) return res.status(404).json({ message: 'Shift not found' });
  res.json(rows[0]);
});

// DELETE /api/shifts/:id   (remove it completely)
router.delete('/:id', async (req, res) => {
  const shiftId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const mine = await client.query(`SELECT 1 FROM shifts WHERE shift_id = $1 AND contractor_id = $2`, [shiftId, req.user.contractorId]);
    if (!mine.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Shift not found' });
    }
    // Hours a driver already recorded stay: they just stop pointing at this shift
    await client.query(`UPDATE time_entries SET shift_id = NULL WHERE shift_id = $1`, [shiftId]);
    await client.query(`DELETE FROM shifts WHERE shift_id = $1`, [shiftId]); // allocations go with it (ON DELETE CASCADE)
    await client.query('COMMIT');
    res.status(204).end();
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// POST /api/shifts/:id/assignments   (put a driver on a shift)
const allocateSchema = z.object({
  driverId: z.number().int(),
  truckId: z.number().int().optional(),
});

router.post('/:id/assignments', async (req, res) => {
  const parsed = allocateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose a driver' });
  const { driverId, truckId } = parsed.data;
  const shiftId = Number(req.params.id);
  const cid = req.user.contractorId;

  const shift = await getShift(shiftId, cid);
  if (!shift) return res.status(404).json({ message: 'Shift not found' });
  if (shift.shift_status === 'cancelled') return res.status(409).json({ message: 'This shift is cancelled' });
  if (shift.drivers.length >= shift.required_drivers) return res.status(409).json({ message: 'This shift is already full' });

  const problem = await allocationProblem(pool, { contractorId: cid, driverId, truckId, date: shift.shift_date, excludeShiftId: shiftId });
  if (problem) return res.status(problem.endsWith('not found') ? 400 : 409).json({ message: problem });

  try {
    await query(`INSERT INTO shift_assignments (shift_id, driver_id, truck_id) VALUES ($1, $2, $3)`,
      [shiftId, driverId, truckId ?? null]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'This driver is already on this shift' });
    throw err;
  }
  await refreshStatus(pool, shiftId);
  res.status(201).json(await getShift(shiftId, cid));
});

// DELETE /api/shifts/:id/assignments/:assignmentId   (take a driver off)
router.delete('/:id/assignments/:assignmentId', async (req, res) => {
  const shiftId = Number(req.params.id);
  const result = await query(
    `DELETE FROM shift_assignments a USING shifts s
      WHERE a.shift_assignment_id = $1 AND a.shift_id = $2
        AND s.shift_id = a.shift_id AND s.contractor_id = $3`,
    [Number(req.params.assignmentId), shiftId, req.user.contractorId]);
  if (!result.rowCount) return res.status(404).json({ message: 'Allocation not found' });
  await refreshStatus(pool, shiftId);
  res.json(await getShift(shiftId, req.user.contractorId));
});

export default router;
