import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TODAY = `(now() AT TIME ZONE 'Australia/Brisbane')::date`;

function requireDriver(req, res, next) {
  if (!req.user?.driverId) return res.status(403).json({ message: 'Only drivers can use this' });
  next();
}

const leaveCols = `l.leave_id, l.leave_type, l.from_date, l.to_date, l.reason, l.status, l.decision_note,
  l.created_at, l.decided_at, (l.to_date - l.from_date + 1) AS days`;

// ================= Driver side =================

// GET /api/leave/mine   my requests, newest first
router.get('/mine', requireDriver, async (req, res) => {
  const { rows } = await query(
    `SELECT ${leaveCols} FROM leave_requests l WHERE l.driver_id = $1 ORDER BY l.from_date DESC`,
    [req.user.driverId]);
  res.json(rows);
});

const applySchema = z.object({
  leaveType: z.enum(['annual', 'personal']),
  fromDate: isoDate,
  toDate: isoDate,
  reason: z.string().trim().max(300).optional().or(z.literal('')),
});

// POST /api/leave   apply for leave
router.post('/', requireDriver, async (req, res) => {
  const parsed = applySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  const d = parsed.data;
  if (d.toDate < d.fromDate) return res.status(400).json({ message: 'The "To" date must be on or after the "From" date' });

  const checks = await query(
    `SELECT $1::date < ${TODAY} AS in_past, ($2::date - $1::date) >= 60 AS too_long,
            EXISTS (SELECT 1 FROM leave_requests
                     WHERE driver_id = $3 AND status IN ('pending', 'approved')
                       AND from_date <= $2::date AND to_date >= $1::date) AS overlaps`,
    [d.fromDate, d.toDate, req.user.driverId]);
  const c = checks.rows[0];
  if (c.in_past) return res.status(400).json({ message: "Leave can't start in the past" });
  if (c.too_long) return res.status(400).json({ message: 'Leave can be at most 60 days in one request' });
  if (c.overlaps) return res.status(409).json({ message: 'You already have leave on some of those days' });

  const { rows } = await query(
    `INSERT INTO leave_requests (driver_id, contractor_id, leave_type, from_date, to_date, reason)
     SELECT d.driver_id, d.contractor_id, $2, $3, $4, $5 FROM drivers d WHERE d.driver_id = $1
     RETURNING leave_id`,
    [req.user.driverId, d.leaveType, d.fromDate, d.toDate, d.reason || null]);
  const created = await query(`SELECT ${leaveCols} FROM leave_requests l WHERE l.leave_id = $1`, [rows[0].leave_id]);
  res.status(201).json(created.rows[0]);
});

// DELETE /api/leave/:id   cancel my own request (pending, or approved leave that hasn't started yet)
router.delete('/:id', requireDriver, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE leave_requests SET status = 'cancelled'
        WHERE leave_id = $1 AND driver_id = $2
          AND (status = 'pending' OR (status = 'approved' AND from_date > ${TODAY}))
        RETURNING leave_id`,
      [Number(req.params.id), req.user.driverId]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: "This leave can't be cancelled (it has started, or was already decided)" });
    }
    // Give the days back: remove the "off" days this leave created
    await client.query('DELETE FROM driver_availability WHERE leave_id = $1', [rows[0].leave_id]);
    await client.query('COMMIT');
    res.status(204).end();
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// ================= Contractor side =================

// GET /api/leave/team?status=pending   everyone's requests
router.get('/team', requireRole('contractor'), async (req, res) => {
  const status = ['pending', 'approved', 'declined', 'cancelled'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `SELECT ${leaveCols}, d.driver_id, u.full_name
       FROM leave_requests l
       JOIN drivers d ON d.driver_id = l.driver_id
       JOIN users u ON u.user_id = d.user_id
      WHERE l.contractor_id = $1 AND ($2::text IS NULL OR l.status = $2)
      ORDER BY (l.status = 'pending') DESC, l.from_date`,
    [req.user.contractorId, status]);
  res.json(rows);
});

// GET /api/leave/team/count   how many are waiting (for the menu badge)
router.get('/team/count', requireRole('contractor'), async (req, res) => {
  const { rows } = await query(
    `SELECT count(*)::int AS pending FROM leave_requests WHERE contractor_id = $1 AND status = 'pending'`,
    [req.user.contractorId]);
  res.json({ pendingLeave: rows[0].pending });
});

const decisionSchema = z.object({
  status: z.enum(['approved', 'declined']),
  note: z.string().trim().max(300).optional().or(z.literal('')),
});

// PATCH /api/leave/:id/decision   approve or decline
router.patch('/:id/decision', requireRole('contractor'), async (req, res) => {
  const parsed = decisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose approve or decline' });
  const { status, note } = parsed.data;
  const leaveId = Number(req.params.id);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT l.leave_id, l.driver_id, l.from_date, l.to_date, l.leave_type, u.full_name
         FROM leave_requests l JOIN drivers d ON d.driver_id = l.driver_id JOIN users u ON u.user_id = d.user_id
        WHERE l.leave_id = $1 AND l.contractor_id = $2 AND l.status = 'pending'
        FOR UPDATE OF l`,
      [leaveId, req.user.contractorId]);
    const leave = found.rows[0];
    if (!leave) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Request not found, or already decided' });
    }

    if (status === 'approved') {
      // Is the driver already on a shift during the leave? Then they must be taken off first.
      const clash = await client.query(
        `SELECT s.shift_date FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
          WHERE a.driver_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
            AND s.shift_date BETWEEN $2 AND $3
          ORDER BY s.shift_date`,
        [leave.driver_id, leave.from_date, leave.to_date]);
      if (clash.rowCount) {
        await client.query('ROLLBACK');
        const days = clash.rows.map(r => r.shift_date).join(', ');
        return res.status(409).json({ message: `${leave.full_name} is on shifts on ${days}. Take them off those shifts first.` });
      }
      // Mark every leave day as "off", so nobody can put them on a shift
      await client.query(
        `INSERT INTO driver_availability (driver_id, available_date, availability_status, notes, leave_id)
         SELECT $1, day::date, 'unavailable', $4, $5
           FROM generate_series($2::date, $3::date, interval '1 day') AS day
         ON CONFLICT (driver_id, available_date)
         DO UPDATE SET availability_status = 'unavailable', notes = EXCLUDED.notes, leave_id = EXCLUDED.leave_id`,
        [leave.driver_id, leave.from_date, leave.to_date,
         leave.leave_type === 'annual' ? 'Annual leave' : 'Personal leave', leave.leave_id]);
    }

    await client.query(
      `UPDATE leave_requests SET status = $1, decision_note = $2, decided_at = now() WHERE leave_id = $3`,
      [status, note || null, leaveId]);
    await client.query('COMMIT');
    res.json({ leaveId, status });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
