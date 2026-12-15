import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged); // any role: admin, contractor or driver

// GET /api/me/photo
router.get('/', async (req, res) => {
  const { rows } = await query('SELECT photo FROM users WHERE user_id = $1', [req.user.userId]);
  res.json({ photo: rows[0]?.photo ?? null });
});

// The browser shrinks the picture first, so a real photo is about 20 to 60 KB.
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
  await query('UPDATE users SET photo = $1, updated_at = now() WHERE user_id = $2', [parsed.data.photo, req.user.userId]);
  res.json({ photo: parsed.data.photo });
});

// DELETE /api/me/photo
router.delete('/', async (req, res) => {
  await query('UPDATE users SET photo = NULL, updated_at = now() WHERE user_id = $1', [req.user.userId]);
  res.status(204).end();
});

export default router;
