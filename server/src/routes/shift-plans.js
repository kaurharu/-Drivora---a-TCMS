import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';
import { allocationProblem, refreshStatus } from '../shift-rules.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

// Add n days to a "YYYY-MM-DD" date (done in UTC so there are no time zone surprises)
function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- Plan a week: one site, a start time (and maybe a driver) for each day ----------
const planSchema = z.object({
  siteId: z.number().int(),
  vehicleType: z.string().trim().max(30).optional().or(z.literal('')),
  shiftDescription: z.string().trim().max(500).optional().or(z.literal('')),
  days: z.array(z.object({
    date: isoDate,
    startTime: time,
    driverId: z.number().int().optional(),
    truckId: z.number().int().optional(),
  })).min(1).max(7),
  repeatWeeks: z.number().int().min(1).max(12).default(1),   // 1 = just this week
});

router.post('/plan', async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the plan', errors: parsed.error.flatten().fieldErrors });
  }
  const p = parsed.data;
  const cid = req.user.contractorId;
  const site = await query(`SELECT 1 FROM sites WHERE site_id = $1 AND contractor_id = $2 AND status = 'active'`, [p.siteId, cid]);
  if (!site.rowCount) return res.status(400).json({ message: 'Site not found' });

  const seriesId = crypto.randomUUID();   // links the shifts made together
  const skipped = [];                     // drivers we couldn't put on, and why
  let created = 0, allocated = 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let w = 0; w < p.repeatWeeks; w++) {
      for (const day of p.days) {
        const date = addDays(day.date, w * 7);
        const { rows } = await client.query(
          `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type, required_drivers, shift_description, series_id)
           VALUES ($1, $2, $3, $4, $5, 1, $6, $7) RETURNING shift_id`,
          [cid, p.siteId, date, day.startTime, p.vehicleType || null, p.shiftDescription || null, seriesId]);
        created++;
        if (!day.driverId) continue;

        const problem = await allocationProblem(client, {
          contractorId: cid, driverId: day.driverId, truckId: day.truckId, date, excludeShiftId: rows[0].shift_id,
        });
        if (problem) { skipped.push({ date, reason: problem }); continue; }
        await client.query(`INSERT INTO shift_assignments (shift_id, driver_id, truck_id) VALUES ($1, $2, $3)`,
          [rows[0].shift_id, day.driverId, day.truckId ?? null]);
        await refreshStatus(client, rows[0].shift_id);
        allocated++;
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ created, allocated, skipped });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// ---------- Copy a week forward, for 1 or more weeks, with or without the drivers ----------
const copySchema = z.object({
  fromWeekStart: isoDate,
  weeks: z.number().int().min(1).max(12).default(1),
  withDrivers: z.boolean().default(false),
});

router.post('/copy-week', async (req, res) => {
  const parsed = copySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose the week to copy and how many weeks' });
  const { fromWeekStart, weeks, withDrivers } = parsed.data;
  const cid = req.user.contractorId;

  // The shifts to copy, with the people on them
  const { rows: source } = await query(
    `SELECT s.shift_id, s.site_id, s.shift_date, s.start_time, s.vehicle_type, s.required_drivers, s.shift_description,
            COALESCE(json_agg(json_build_object('driverId', a.driver_id, 'truckId', a.truck_id))
              FILTER (WHERE a.shift_assignment_id IS NOT NULL), '[]') AS drivers
       FROM shifts s
       LEFT JOIN shift_assignments a ON a.shift_id = s.shift_id AND a.assignment_status = 'active'
      WHERE s.contractor_id = $1 AND s.shift_status <> 'cancelled'
        AND s.shift_date BETWEEN $2::date AND $2::date + 6
      GROUP BY s.shift_id
      ORDER BY s.shift_date, s.start_time`,
    [cid, fromWeekStart]);
  if (source.length === 0) return res.status(400).json({ message: 'There are no shifts in this week to copy' });

  const skippedWeeks = [];   // weeks that already had shifts, so we left them alone
  const skipped = [];        // drivers we couldn't copy, and why
  let created = 0, allocated = 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let w = 1; w <= weeks; w++) {
      const weekStart = addDays(fromWeekStart, w * 7);
      const existing = await client.query(
        `SELECT count(*)::int AS n FROM shifts
          WHERE contractor_id = $1 AND shift_status <> 'cancelled' AND shift_date BETWEEN $2::date AND $2::date + 6`,
        [cid, weekStart]);
      if (existing.rows[0].n > 0) { skippedWeeks.push(weekStart); continue; }

      const seriesId = crypto.randomUUID();
      for (const s of source) {
        const date = addDays(s.shift_date, w * 7);
        const { rows } = await client.query(
          `INSERT INTO shifts (contractor_id, site_id, shift_date, start_time, vehicle_type, required_drivers, shift_description, series_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING shift_id`,
          [cid, s.site_id, date, s.start_time, s.vehicle_type, s.required_drivers, s.shift_description, seriesId]);
        created++;
        if (!withDrivers) continue;

        for (const a of s.drivers) {
          const problem = await allocationProblem(client, {
            contractorId: cid, driverId: a.driverId, truckId: a.truckId ?? undefined, date, excludeShiftId: rows[0].shift_id,
          });
          if (problem) { skipped.push({ date, reason: problem }); continue; }
          await client.query(`INSERT INTO shift_assignments (shift_id, driver_id, truck_id) VALUES ($1, $2, $3)`,
            [rows[0].shift_id, a.driverId, a.truckId]);
          allocated++;
        }
        if (s.drivers.length) await refreshStatus(client, rows[0].shift_id);
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ created, allocated, skipped, skippedWeeks });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
