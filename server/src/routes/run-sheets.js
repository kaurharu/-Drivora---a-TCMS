import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';
import { rawFile, readUpload, sendFile } from '../files.js';
import { putFile, randomPart, redirectToFile, removeFiles } from '../storage.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TODAY = `(now() AT TIME ZONE 'Australia/Brisbane')::date`;
const KEEP_DAYS = 30;

function requireDriver(req, res, next) {
  if (!req.user?.driverId) return res.status(403).json({ message: 'Only drivers can use this' });
  next();
}

// Run sheets are deleted 30 days after upload. We tidy up whenever someone looks,
// so no separate timer (cron job) is needed.
async function removeOld() {
  const { rows } = await query(
    `DELETE FROM run_sheets WHERE created_at < now() - interval '${KEEP_DAYS} days' RETURNING storage_path`);
  await removeFiles(rows.map(r => r.storage_path));   // and the files in Supabase
}

// The list never includes the file bytes, only details
const cols = `r.run_sheet_id, r.work_date, r.file_name, r.mime_type, r.size_bytes, r.created_at,
  (r.created_at + interval '${KEEP_DAYS} days')::date AS delete_on,
  date_trunc('week', r.work_date)::date AS week_start`;

// ================= Driver side =================

// GET /api/run-sheets/mine
router.get('/mine', requireDriver, async (req, res) => {
  await removeOld();
  const sheets = await query(`SELECT ${cols} FROM run_sheets r WHERE r.driver_id = $1 ORDER BY r.work_date DESC, r.created_at`,
    [req.user.driverId]);
  const sends = await query('SELECT week_start, sent_at FROM run_sheet_sends WHERE driver_id = $1', [req.user.driverId]);
  res.json({ sheets: sheets.rows, sentWeeks: sends.rows });
});

// POST /api/run-sheets?date=2026-12-15   body: the file itself
router.post('/', requireDriver, rawFile, async (req, res) => {
  const date = req.query.date ?? null;
  if (date !== null && !isoDate.safeParse(date).success) return res.status(400).json({ message: 'Pick a valid date' });
  const file = readUpload(req);
  if (file.error) return res.status(400).json({ message: file.error });

  // Check the day first, so we never store a file we then refuse
  const day = await query(
    `SELECT COALESCE($1::date, ${TODAY}) AS work_date,
            COALESCE($1::date, ${TODAY}) BETWEEN ${TODAY} - 14 AND ${TODAY} AS ok`, [date]);
  if (!day.rows[0].ok) return res.status(400).json({ message: 'Run sheets can be added for today or the last 14 days' });

  // run-sheets/<contractor>/<driver>/<date>-<random>.jpg   (the random part makes it unguessable)
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `run-sheets/${req.user.contractorId}/${req.user.driverId}/${day.rows[0].work_date}-${randomPart()}.${ext}`;
  await putFile(path, file.data, file.type);

  try {
    const { rows } = await query(
      `INSERT INTO run_sheets (driver_id, contractor_id, work_date, file_name, mime_type, size_bytes, storage_path)
       SELECT $1, d.contractor_id, $2::date, $3, $4, $5, $6 FROM drivers d WHERE d.driver_id = $1
       RETURNING run_sheet_id`,
      [req.user.driverId, day.rows[0].work_date, file.name, file.type, file.data.length, path]);
    res.status(201).json({ runSheetId: rows[0].run_sheet_id });
  } catch (err) {
    await removeFiles([path]);    // don't leave a file behind if saving the record failed
    throw err;
  }
});

// DELETE /api/run-sheets/:id   (only before that week is sent)
// DELETE /api/run-sheets/:id   a driver removes a run sheet they uploaded by mistake (also from Supabase)
router.delete('/:id', requireDriver, async (req, res) => {
  const { rows } = await query(
    `DELETE FROM run_sheets WHERE run_sheet_id = $1 AND driver_id = $2 RETURNING storage_path`,
    [req.params.id, req.user.driverId]);
  if (!rows[0]) return res.status(404).json({ message: 'Run sheet not found' });
  await removeFiles([rows[0].storage_path]);
  res.status(204).end();
});

// PUT /api/run-sheets/:id   body: the new file. Swaps a wrong photo for the right one (same day).
router.put('/:id', requireDriver, rawFile, async (req, res) => {
  const old = await query('SELECT work_date, contractor_id, storage_path FROM run_sheets WHERE run_sheet_id = $1 AND driver_id = $2',
    [req.params.id, req.user.driverId]);
  if (!old.rows[0]) return res.status(404).json({ message: 'Run sheet not found' });
  const file = readUpload(req);
  if (file.error) return res.status(400).json({ message: file.error });

  const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg');
  const { work_date, contractor_id, storage_path } = old.rows[0];
  const path = `run-sheets/${contractor_id}/${req.user.driverId}/${work_date}-${randomPart()}.${ext}`;
  await putFile(path, file.data, file.type);
  await query(
    `UPDATE run_sheets SET file_name = $1, mime_type = $2, size_bytes = $3, storage_path = $4, data = NULL
      WHERE run_sheet_id = $5`,
    [file.name, file.type, file.data.length, path, req.params.id]);
  await removeFiles([storage_path]);   // the wrong file goes from Supabase too
  res.json({ runSheetId: Number(req.params.id) });
});

// POST /api/run-sheets/send   body: { "weekStart": "2026-12-14" }
router.post('/send', requireDriver, async (req, res) => {
  const parsed = z.object({ weekStart: isoDate }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Pick a week' });
  const { rows } = await query(
    `INSERT INTO run_sheet_sends (driver_id, week_start)
     SELECT $1, $2::date
      WHERE EXISTS (SELECT 1 FROM run_sheets WHERE driver_id = $1 AND date_trunc('week', work_date)::date = $2::date)
     ON CONFLICT DO NOTHING
     RETURNING sent_at`,
    [req.user.driverId, parsed.data.weekStart]);
  if (!rows[0]) return res.status(400).json({ message: 'Nothing to send for that week, or it was already sent' });
  res.status(201).json({ weekStart: parsed.data.weekStart, sentAt: rows[0].sent_at });
});

// ================= Contractor side =================

// GET /api/run-sheets/team?driverId=2   (only weeks the driver has sent)
router.get('/team', requireRole('contractor'), async (req, res) => {
  await removeOld();
  const driverId = Number(req.query.driverId);
  if (!driverId) return res.status(400).json({ message: 'Pick a driver' });
  const { rows } = await query(
    `SELECT ${cols}, s.sent_at
       FROM run_sheets r
       JOIN run_sheet_sends s ON s.driver_id = r.driver_id AND s.week_start = date_trunc('week', r.work_date)::date
      WHERE r.driver_id = $1 AND r.contractor_id = $2
      ORDER BY r.work_date DESC, r.created_at`,
    [driverId, req.user.contractorId]);
  res.json(rows);
});

// ================= Both =================

// GET /api/run-sheets/:id/file   the driver who uploaded it, or their contractor once sent
router.get('/:id/file', async (req, res) => {
  const { rows } = await query(
    `SELECT r.file_name AS name, r.mime_type AS type, r.data, r.storage_path
       FROM run_sheets r
      WHERE r.run_sheet_id = $1
        AND (r.driver_id = $2
             OR (r.contractor_id = $3 AND $4 = 'contractor' AND EXISTS (
                  SELECT 1 FROM run_sheet_sends s
                   WHERE s.driver_id = r.driver_id AND s.week_start = date_trunc('week', r.work_date)::date)))`,
    [req.params.id, req.user.driverId ?? 0, req.user.contractorId ?? 0, req.user.role]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  if (rows[0].storage_path) return redirectToFile(res, rows[0].storage_path);
  sendFile(res, rows[0]);          // an older run sheet that hasn't been moved yet
});

export default router;
