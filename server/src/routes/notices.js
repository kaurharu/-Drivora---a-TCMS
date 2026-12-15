import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { rawFile, readUpload, sendFile } from '../files.js';
import { markSeen, requireTeam } from '../team.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged, requireTeam);

const isContractor = (req) => req.user.role === 'contractor';

// GET /api/notices   pinned first, then newest. Opening the board marks it as seen.
router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT n.notice_id, n.title, n.body, n.pinned, n.created_at, (n.photo IS NOT NULL) AS has_photo,
            u.full_name AS author_name, u.role AS author_role, (n.author_id = $2) AS mine,
            (SELECT count(*)::int FROM notice_comments c WHERE c.notice_id = n.notice_id) AS comment_count
       FROM notices n JOIN users u ON u.user_id = n.author_id
      WHERE n.contractor_id = $1
      ORDER BY n.pinned DESC, n.created_at DESC
      LIMIT 100`,
    [req.user.contractorId, req.user.userId]);
  await markSeen(query, req.user.userId, 'notices_seen_at');
  res.json(rows);
});

const noticeSchema = z.object({
  title: z.string().trim().min(1, 'Add a title').max(100),
  body: z.string().trim().min(1, 'Add a message').max(1000),
});

// POST /api/notices   body: { title, body }. A photo goes up next with PUT /:id/photo
router.post('/', async (req, res) => {
  const parsed = noticeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const { rows } = await query(
    `INSERT INTO notices (contractor_id, author_id, title, body) VALUES ($1, $2, $3, $4) RETURNING notice_id`,
    [req.user.contractorId, req.user.userId, parsed.data.title, parsed.data.body]);
  res.status(201).json({ noticeId: rows[0].notice_id });
});

// PUT /api/notices/:id/photo   body: the picture. Only the person who posted it.
router.put('/:id/photo', rawFile, async (req, res) => {
  const file = readUpload(req);
  if (file.error) return res.status(400).json({ message: file.error });
  if (!file.type.startsWith('image/')) return res.status(400).json({ message: 'Use a photo' });
  const { rowCount } = await query(
    'UPDATE notices SET photo_type = $1, photo = $2 WHERE notice_id = $3 AND author_id = $4',
    [file.type, file.data, req.params.id, req.user.userId]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

// GET /api/notices/:id/photo
router.get('/:id/photo', async (req, res) => {
  const { rows } = await query(
    `SELECT 'notice-' || notice_id || '.jpg' AS name, photo_type AS type, photo AS data
       FROM notices WHERE notice_id = $1 AND contractor_id = $2 AND photo IS NOT NULL`,
    [req.params.id, req.user.contractorId]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  sendFile(res, rows[0]);
});

// PATCH /api/notices/:id/pin   body: { pinned: true }. Contractor only.
router.patch('/:id/pin', async (req, res) => {
  if (!isContractor(req)) return res.status(403).json({ message: 'Only your contractor can pin notices' });
  const parsed = z.object({ pinned: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Say pinned true or false' });
  const { rowCount } = await query('UPDATE notices SET pinned = $1 WHERE notice_id = $2 AND contractor_id = $3',
    [parsed.data.pinned, req.params.id, req.user.contractorId]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.json({ pinned: parsed.data.pinned });
});

// DELETE /api/notices/:id   the person who posted it, or the contractor
router.delete('/:id', async (req, res) => {
  const { rowCount } = await query(
    `DELETE FROM notices WHERE notice_id = $1 AND contractor_id = $2 AND (author_id = $3 OR $4)`,
    [req.params.id, req.user.contractorId, req.user.userId, isContractor(req)]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

// ---------- Comments ----------

// GET /api/notices/:id/comments
router.get('/:id/comments', async (req, res) => {
  const { rows } = await query(
    `SELECT c.comment_id, c.body, c.created_at, u.full_name AS author_name, (c.author_id = $3) AS mine
       FROM notice_comments c
       JOIN notices n ON n.notice_id = c.notice_id
       JOIN users u ON u.user_id = c.author_id
      WHERE c.notice_id = $1 AND n.contractor_id = $2
      ORDER BY c.created_at`,
    [req.params.id, req.user.contractorId, req.user.userId]);
  res.json(rows);
});

// POST /api/notices/:id/comments   body: { body }
router.post('/:id/comments', async (req, res) => {
  const parsed = z.object({ body: z.string().trim().min(1, 'Write a comment').max(500) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const { rows } = await query(
    `INSERT INTO notice_comments (notice_id, author_id, body)
     SELECT notice_id, $3, $4 FROM notices WHERE notice_id = $1 AND contractor_id = $2
     RETURNING comment_id`,
    [req.params.id, req.user.contractorId, req.user.userId, parsed.data.body]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  res.status(201).json({ commentId: rows[0].comment_id });
});

// DELETE /api/notices/comments/:commentId   the person who wrote it, or the contractor
router.delete('/comments/:commentId', async (req, res) => {
  const { rowCount } = await query(
    `DELETE FROM notice_comments c USING notices n
      WHERE c.comment_id = $1 AND n.notice_id = c.notice_id AND n.contractor_id = $2
        AND (c.author_id = $3 OR $4)`,
    [req.params.commentId, req.user.contractorId, req.user.userId, isContractor(req)]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

export default router;
