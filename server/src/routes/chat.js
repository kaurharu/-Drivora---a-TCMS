import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { rawFile, readUpload, sendFile } from '../files.js';
import { markSeen, requireTeam } from '../team.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged, requireTeam);

const cols = `m.message_id, m.body, m.created_at, (m.photo IS NOT NULL) AS has_photo,
  u.full_name AS author_name, u.role AS author_role, (m.author_id = $2) AS mine`;

// GET /api/chat/unread   numbers for the menu badges (chat and notice board)
router.get('/unread', async (req, res) => {
  const { rows } = await query(
    `SELECT
       (SELECT count(*)::int FROM chat_messages m
         WHERE m.contractor_id = $1 AND m.author_id <> $2
           AND m.created_at > COALESCE(s.chat_seen_at, '-infinity')) AS "unreadChat",
       (SELECT count(*)::int FROM notices n
         WHERE n.contractor_id = $1 AND n.author_id <> $2
           AND n.created_at > COALESCE(s.notices_seen_at, '-infinity')) AS "newNotices"
     FROM (SELECT 1) one LEFT JOIN team_seen s ON s.user_id = $2`,
    [req.user.contractorId, req.user.userId]);
  res.json(rows[0]);
});

// GET /api/chat            the latest 100 messages
// GET /api/chat?after=57   only messages newer than 57 (the page asks every few seconds)
router.get('/', async (req, res) => {
  const after = Number(req.query.after) || 0;
  const { rows } = await query(
    after
      ? `SELECT ${cols} FROM chat_messages m JOIN users u ON u.user_id = m.author_id
          WHERE m.contractor_id = $1 AND m.message_id > $3 ORDER BY m.message_id LIMIT 200`
      : `SELECT * FROM (SELECT ${cols} FROM chat_messages m JOIN users u ON u.user_id = m.author_id
          WHERE m.contractor_id = $1 ORDER BY m.message_id DESC LIMIT 100) latest ORDER BY message_id`,
    after ? [req.user.contractorId, req.user.userId, after] : [req.user.contractorId, req.user.userId]);
  await markSeen(query, req.user.userId, 'chat_seen_at');
  res.json(rows);
});

// GET /api/chat/members   how many people are in the team (contractor + active drivers)
router.get('/members', async (req, res) => {
  const { rows } = await query(
    `SELECT c.company_name, c.trading_name,
            1 + (SELECT count(*)::int FROM drivers d WHERE d.contractor_id = c.contractor_id
                   AND d.driver_status = 'active' AND NOT d.is_owner_driver) AS members
       FROM contractors c WHERE c.contractor_id = $1`,
    [req.user.contractorId]);
  res.json(rows[0]);
});

// POST /api/chat   body: { body: "Morning all" }
router.post('/', async (req, res) => {
  const parsed = z.object({ body: z.string().trim().min(1, 'Write a message').max(1000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const { rows } = await query(
    'INSERT INTO chat_messages (contractor_id, author_id, body) VALUES ($1, $2, $3) RETURNING message_id',
    [req.user.contractorId, req.user.userId, parsed.data.body]);
  res.status(201).json({ messageId: rows[0].message_id });
});

// POST /api/chat/photo   body: the picture itself
router.post('/photo', rawFile, async (req, res) => {
  const file = readUpload(req);
  if (file.error) return res.status(400).json({ message: file.error });
  if (!file.type.startsWith('image/')) return res.status(400).json({ message: 'Use a photo' });
  const { rows } = await query(
    'INSERT INTO chat_messages (contractor_id, author_id, photo_type, photo) VALUES ($1, $2, $3, $4) RETURNING message_id',
    [req.user.contractorId, req.user.userId, file.type, file.data]);
  res.status(201).json({ messageId: rows[0].message_id });
});

// GET /api/chat/:id/photo
router.get('/:id/photo', async (req, res) => {
  const { rows } = await query(
    `SELECT 'chat-' || message_id || '.jpg' AS name, photo_type AS type, photo AS data
       FROM chat_messages WHERE message_id = $1 AND contractor_id = $2 AND photo IS NOT NULL`,
    [req.params.id, req.user.contractorId]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  sendFile(res, rows[0]);
});

// DELETE /api/chat/:id   your own message, or any message if you're the contractor
router.delete('/:id', async (req, res) => {
  const { rowCount } = await query(
    `DELETE FROM chat_messages WHERE message_id = $1 AND contractor_id = $2 AND (author_id = $3 OR $4)`,
    [req.params.id, req.user.contractorId, req.user.userId, req.user.role === 'contractor']);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

export default router;
