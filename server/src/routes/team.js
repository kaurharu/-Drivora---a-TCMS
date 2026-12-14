import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { minutesSql } from './time-entries.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
function range(req, res) {
  const from = isoDate.safeParse(req.query.from);
  const to = isoDate.safeParse(req.query.to);
  if (!from.success || !to.success) {
    res.status(400).json({ message: 'from and to dates are required (YYYY-MM-DD)' });
    return null;
  }
  return [from.data, to.data];
}

// GET /api/team/availability?from=...&to=...   - who is away, for all my drivers
router.get('/availability', async (req, res) => {
  const r = range(req, res); if (!r) return;
  const { rows } = await query(
    `SELECT d.driver_id, u.full_name, a.available_date, a.availability_status, a.notes
       FROM driver_availability a
       JOIN drivers d ON d.driver_id = a.driver_id
       JOIN users u   ON u.user_id = d.user_id
      WHERE d.contractor_id = $1 AND a.available_date BETWEEN $2 AND $3
      ORDER BY a.available_date, u.full_name`,
    [req.user.contractorId, ...r]);
  res.json(rows);
});

// GET /api/team/hours?from=...&to=...   - weekly totals for every driver
router.get('/hours', async (req, res) => {
  const r = range(req, res); if (!r) return;
  const { rows } = await query(
    `SELECT d.driver_id, u.full_name, d.is_owner_driver,
            COALESCE(SUM(${minutesSql}), 0)::int AS total_minutes,
            COUNT(e.time_entry_id)::int AS days_worked,
            COUNT(*) FILTER (WHERE e.time_entry_id IS NOT NULL AND e.end_time IS NULL)::int AS days_not_finished
       FROM drivers d
       JOIN users u ON u.user_id = d.user_id
       LEFT JOIN time_entries e ON e.driver_id = d.driver_id AND e.work_date BETWEEN $2 AND $3
      WHERE d.contractor_id = $1 AND d.driver_status = 'active'
      GROUP BY d.driver_id, u.full_name, d.is_owner_driver
      ORDER BY d.is_owner_driver DESC, u.full_name`,
    [req.user.contractorId, ...r]);
  res.json(rows);
});

// GET /api/team/drivers/:id/hours?from=...&to=...   - one driver's days, with edit history
router.get('/drivers/:id/hours', async (req, res) => {
  const r = range(req, res); if (!r) return;
  const driverId = Number(req.params.id);

  // Hotel key card again: only my own drivers
  const mine = await query('SELECT 1 FROM drivers WHERE driver_id = $1 AND contractor_id = $2', [driverId, req.user.contractorId]);
  if (!mine.rowCount) return res.status(404).json({ message: 'Driver not found' });

  const { rows } = await query(
    `SELECT e.time_entry_id, e.work_date, to_char(e.start_time, 'HH24:MI') AS start_time,
            to_char(e.end_time, 'HH24:MI') AS end_time, e.is_edited, ${minutesSql} AS minutes,
            COALESCE((SELECT json_agg(json_build_object(
                        'oldStart', to_char(c.old_start_time, 'HH24:MI'),
                        'oldEnd',   to_char(c.old_end_time, 'HH24:MI'),
                        'changedAt', c.changed_at) ORDER BY c.changed_at)
                        FROM time_entry_changes c WHERE c.time_entry_id = e.time_entry_id), '[]') AS changes
       FROM time_entries e
      WHERE e.driver_id = $1 AND e.work_date BETWEEN $2 AND $3
      ORDER BY e.work_date`,
    [driverId, ...r]);
  const totalMinutes = rows.reduce((sum, x) => sum + (x.minutes ?? 0), 0);
  res.json({ entries: rows, totalMinutes });
});

export default router;