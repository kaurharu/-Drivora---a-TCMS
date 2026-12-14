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

const TZ = 'Australia/Brisbane';
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

// Minutes worked; if the finish is "earlier" than the start, the shift went past midnight
export const minutesSql = `
  CASE WHEN e.end_time IS NULL THEN NULL
       ELSE (EXTRACT(EPOCH FROM (e.end_time - e.start_time)) / 60)::int
            + CASE WHEN e.end_time < e.start_time THEN 1440 ELSE 0 END
  END`;

const entrySql = `
  SELECT e.time_entry_id, e.work_date, to_char(e.start_time, 'HH24:MI') AS start_time,
         to_char(e.end_time, 'HH24:MI') AS end_time, e.is_edited, e.shift_id,
         ${minutesSql} AS minutes
    FROM time_entries e`;

// GET /api/time-entries?from=2026-12-14&to=2026-12-20
router.get('/', async (req, res) => {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) return res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });

  const { rows } = await query(
    `${entrySql} WHERE e.driver_id = $1 AND e.work_date BETWEEN $2 AND $3 ORDER BY e.work_date`,
    [req.user.driverId, from.data, to.data]);
  const totalMinutes = rows.reduce((sum, r) => sum + (r.minutes ?? 0), 0);
  res.json({ entries: rows, totalMinutes });
});

// POST /api/time-entries/start   - "Start" button: today, right now (Brisbane time)
router.post('/start', async (req, res) => {
  try {
    const { rows } = await query(
      `INSERT INTO time_entries (driver_id, work_date, start_time, shift_id)
       SELECT $1, today, date_trunc('minute', (now() AT TIME ZONE '${TZ}'))::time,
              (SELECT s.shift_id FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
                WHERE a.driver_id = $1 AND a.assignment_status = 'active'
                  AND s.shift_status <> 'cancelled' AND s.shift_date = today
                LIMIT 1)
         FROM (SELECT (now() AT TIME ZONE '${TZ}')::date AS today) t
       RETURNING time_entry_id`,
      [req.user.driverId]);
    const entry = await query(`${entrySql} WHERE e.time_entry_id = $1`, [rows[0].time_entry_id]);
    res.status(201).json(entry.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You have already started today' });
    throw err;
  }
});

// POST /api/time-entries/:id/finish   - "Finish" button: right now (Brisbane time)
router.post('/:id/finish', async (req, res) => {
  const { rows } = await query(
    `UPDATE time_entries SET end_time = date_trunc('minute', (now() AT TIME ZONE '${TZ}'))::time, updated_at = now()
      WHERE time_entry_id = $1 AND driver_id = $2 AND end_time IS NULL
      RETURNING time_entry_id`,
    [Number(req.params.id), req.user.driverId]);
  if (!rows[0]) return res.status(404).json({ message: 'No started day to finish' });
  const entry = await query(`${entrySql} WHERE e.time_entry_id = $1`, [rows[0].time_entry_id]);
  res.json(entry.rows[0]);
});

const editSchema = z.object({
  startTime: hhmm,
  endTime: hhmm.nullable().optional(),
});

// PUT /api/time-entries/2026-12-15   - type in or fix a day's times
router.put('/:date', async (req, res) => {
  const date = isoDate.safeParse(req.params.date);
  const parsed = editSchema.safeParse(req.body);
  if (!date.success || !parsed.success) return res.status(400).json({ message: 'Use times like 06:00' });
  const { startTime, endTime } = parsed.data;

  // No future days: you can't log hours you haven't worked yet
  const future = await query(`SELECT $1::date > (now() AT TIME ZONE '${TZ}')::date AS is_future`, [date.data]);
  if (future.rows[0].is_future) return res.status(400).json({ message: "You can't enter hours for a future day" });

  const old = await query(
    `SELECT time_entry_id, start_time, end_time FROM time_entries WHERE driver_id = $1 AND work_date = $2`,
    [req.user.driverId, date.data]);

  let id;
  if (old.rows[0]) {
    id = old.rows[0].time_entry_id;
    // Keep the old times before changing them (the audit trail)
    await query(
      `INSERT INTO time_entry_changes (time_entry_id, old_start_time, old_end_time, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [id, old.rows[0].start_time, old.rows[0].end_time, req.user.userId]);
    await query(
      `UPDATE time_entries SET start_time = $1, end_time = $2, is_edited = true, updated_at = now()
        WHERE time_entry_id = $3`,
      [startTime, endTime ?? null, id]);
  } else {
    const ins = await query(
      `INSERT INTO time_entries (driver_id, work_date, start_time, end_time, is_edited)
       VALUES ($1, $2, $3, $4, true) RETURNING time_entry_id`,
      [req.user.driverId, date.data, startTime, endTime ?? null]);
    id = ins.rows[0].time_entry_id;
  }
  const entry = await query(`${entrySql} WHERE e.time_entry_id = $1`, [id]);
  res.json(entry.rows[0]);
});

export default router;