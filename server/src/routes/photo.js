import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { putFile, randomPart, redirectToFile, removeFiles } from '../storage.js';

// The address the browser uses for someone's photo. "?v=" changes when the photo changes,
// so phones fetch the new one instead of showing an old copy.
// (Until an old photo is moved to Supabase, the old data stays in users.photo.)
export const photoSql = (u = 'u') => `CASE WHEN ${u}.photo_path IS NOT NULL
  THEN '/api/photos/' || ${u}.user_id || '?v=' || floor(extract(epoch FROM ${u}.photo_updated_at))::bigint
  ELSE ${u}.photo END`;

// ---------- /api/me/photo: your own photo ----------
const router = Router();
router.use(requireAuth, requirePasswordChanged); // any role: admin, contractor or driver

// GET /api/me/photo
router.get('/', async (req, res) => {
  const { rows } = await query(`SELECT ${photoSql()} AS photo FROM users u WHERE u.user_id = $1`, [req.user.userId]);
  res.json({ photo: rows[0]?.photo ?? null });
});

// The browser shrinks the picture to a small square JPG first (about 20 to 60 KB).
// We still check the type and size here: never trust the browser alone.
const photoSchema = z.object({
  photo: z.string()
    .max(300_000, 'Photo is too large')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Use a JPG, PNG or WebP image'),
});

// PUT /api/me/photo   body: { "photo": "data:image/jpeg;base64,..." }
router.put('/', async (req, res) => {
  const parsed = photoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });

  const [, type, base64] = parsed.data.photo.match(/^data:(image\/\w+);base64,(.+)$/);
  const path = `photos/${req.user.userId}/${randomPart()}.${type.split('/')[1].replace('jpeg', 'jpg')}`;
  await putFile(path, Buffer.from(base64, 'base64'), type);

  const old = await query('SELECT photo_path FROM users WHERE user_id = $1', [req.user.userId]);
  const { rows } = await query(
    `UPDATE users u SET photo_path = $1, photo_updated_at = now(), photo = NULL, updated_at = now()
      WHERE u.user_id = $2 RETURNING ${photoSql()} AS photo`,
    [path, req.user.userId]);
  await removeFiles([old.rows[0]?.photo_path]);   // the previous photo is no longer needed
  res.json({ photo: rows[0].photo });
});

// DELETE /api/me/photo
router.delete('/', async (req, res) => {
  const old = await query('SELECT photo_path FROM users WHERE user_id = $1', [req.user.userId]);
  await query('UPDATE users SET photo = NULL, photo_path = NULL, photo_updated_at = NULL, updated_at = now() WHERE user_id = $1',
    [req.user.userId]);
  await removeFiles([old.rows[0]?.photo_path]);
  res.status(204).end();
});

export default router;

// ---------- /api/photos/:userId: open someone's photo ----------
// Allowed: yourself, the admin, or anyone in the same contractor's team.
export const photoViewRoutes = Router();
photoViewRoutes.use(requireAuth, requirePasswordChanged);

const teamOf = (col) => `COALESCE((SELECT contractor_id FROM contractors WHERE user_id = ${col}),
                                  (SELECT contractor_id FROM drivers WHERE user_id = ${col}))`;

photoViewRoutes.get('/:userId', async (req, res) => {
  const userId = Number(req.params.userId);
  const { rows } = await query(
    `SELECT u.photo_path FROM users u
      WHERE u.user_id = $1 AND u.photo_path IS NOT NULL
        AND ($1 = $2 OR $3 = 'admin' OR ${teamOf('u.user_id')} = ${teamOf('$2::int')})`,
    [userId, req.user.userId, req.user.role]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  await redirectToFile(res, rows[0].photo_path);
});
