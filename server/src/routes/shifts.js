import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// One shift with its site and everyone allocated to it (as a list inside the row)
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

// GET /api/shifts?from=2026-12-14&to=2026-12-20
router.get('/', async (req, res) => {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) return res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });

  const { rows } = await query(
    `${shiftSql}
      WHERE s.contractor_id = $1 AND s.shift_date BETWEEN $2 AND $3
      GROUP BY s.shift_id, si.site_name
      ORDER BY s.shift_date, s.start_time`,
    [req.user.contractorId, from.data, to.data]
  );
  res.json(rows);
});

const shiftSchema = z.object({
  siteId: z.number().int(),
  shiftDate: isoDate,
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), // "06:00"
  vehicleType: z.string().trim().max(30).optional().or(z.literal('')),
  requiredDrivers: z.number().int().min(1).max(20).default(1),
  shiftDescription: z.string().trim().max(500).optional().or(z.literal('')),
});

// POST /api/shifts
router.post('/', async (req, res) => {
  const parsed = shiftSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;

  const site = await query(`SELECT 1 FROM sites WHERE site_id = $1 AND contractor_id = $2 AND status = 'active'`,
    [d.siteId, req.user.contractorId]);
  if (!site.rowCount) return res.status(400).json({ message: 'Site not found' });

  const { rows } = await query(
    `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type, required_drivers, shift_description)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING shift_id`,
    [req.user.contractorId, d.siteId, d.shiftDate, d.startTime, d.vehicleType || null, d.requiredDrivers, d.shiftDescription || null]
  );
  res.status(201).json({ shiftId: rows[0].shift_id });
});

// PATCH /api/shifts/:id/cancel
router.patch('/:id/cancel', async (req, res) => {
  const { rows } = await query(
    `UPDATE shifts SET shift_status = 'cancelled'
      WHERE shift_id = $1 AND contractor_id = $2 AND shift_status <> 'completed'
      RETURNING shift_id, shift_status`,
    [Number(req.params.id), req.user.contractorId]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Shift not found' });
  res.json(rows[0]);
});

// ---------- NEW in Step 5g ----------

// After any allocation change: "allocated" when full, otherwise "open"
async function refreshStatus(shiftId) {
  await query(
    `UPDATE shifts s SET shift_status = CASE
        WHEN (SELECT count(*) FROM shift_assignments a
               WHERE a.shift_id = s.shift_id AND a.assignment_status = 'active') >= s.required_drivers
        THEN 'allocated' ELSE 'open' END
      WHERE s.shift_id = $1 AND s.shift_status IN ('open', 'allocated')`,
    [shiftId]
  );
}

async function getShift(shiftId, contractorId) {
  const { rows } = await query(
    `${shiftSql} WHERE s.shift_id = $1 AND s.contractor_id = $2 GROUP BY s.shift_id, si.site_name`,
    [shiftId, contractorId]
  );
  return rows[0];
}

// GET /api/shifts/:id
router.get('/:id', async (req, res) => {
  const shift = await getShift(Number(req.params.id), req.user.contractorId);
  if (!shift) return res.status(404).json({ message: 'Shift not found' });
  res.json(shift);
});

const allocateSchema = z.object({
  driverId: z.number().int(),
  truckId: z.number().int().optional(),
});

// POST /api/shifts/:id/assignments   body: { "driverId": 1, "truckId": 1 }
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

  // 1. Driver belongs to this contractor and is active
  const driver = await query(
    `SELECT 1 FROM drivers WHERE driver_id = $1 AND contractor_id = $2 AND driver_status = 'active'`, [driverId, cid]);
  if (!driver.rowCount) return res.status(400).json({ message: 'Driver not found' });

  // 2. Driver hasn't marked the day unavailable
  const away = await query(
    `SELECT 1 FROM driver_availability
      WHERE driver_id = $1 AND available_date = $2 AND availability_status = 'unavailable'`,
    [driverId, shift.shift_date]);
  if (away.rowCount) return res.status(409).json({ message: 'This driver is unavailable on that day' });

  // 3. Driver isn't on another shift that day
  const busy = await query(
    `SELECT 1 FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
      WHERE a.driver_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
        AND s.shift_date = $2 AND s.shift_id <> $3`,
    [driverId, shift.shift_date, shiftId]);
  if (busy.rowCount) return res.status(409).json({ message: 'This driver already has a shift that day' });

  // 4. Truck belongs to this contractor, is active, and isn't out on another shift that day
  if (truckId) {
    const truck = await query(`SELECT truck_status FROM trucks WHERE truck_id = $1 AND contractor_id = $2`, [truckId, cid]);
    if (!truck.rowCount) return res.status(400).json({ message: 'Truck not found' });
    if (truck.rows[0].truck_status !== 'active') return res.status(409).json({ message: 'This truck is not available (in service or inactive)' });

    const booked = await query(
      `SELECT 1 FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
        WHERE a.truck_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
          AND s.shift_date = $2 AND s.shift_id <> $3`,
      [truckId, shift.shift_date, shiftId]);
    if (booked.rowCount) return res.status(409).json({ message: 'This truck is already booked that day' });
  }

  try {
    await query(`INSERT INTO shift_assignments (shift_id, driver_id, truck_id) VALUES ($1, $2, $3)`,
      [shiftId, driverId, truckId ?? null]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'This driver is already on this shift' });
    throw err;
  }
  await refreshStatus(shiftId);
  res.status(201).json(await getShift(shiftId, cid));
});

// DELETE /api/shifts/:id/assignments/:assignmentId
router.delete('/:id/assignments/:assignmentId', async (req, res) => {
  const shiftId = Number(req.params.id);
  const result = await query(
    `DELETE FROM shift_assignments a USING shifts s
      WHERE a.shift_assignment_id = $1 AND a.shift_id = $2
        AND s.shift_id = a.shift_id AND s.contractor_id = $3`,
    [Number(req.params.assignmentId), shiftId, req.user.contractorId]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Allocation not found' });
  await refreshStatus(shiftId);
  res.json(await getShift(shiftId, req.user.contractorId));
});

export default router;