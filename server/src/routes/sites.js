import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

// GET /api/sites?status=active
router.get('/', async (req, res) => {
  const status = ['active', 'inactive'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `SELECT site_id, site_name, site_address, status FROM sites
      WHERE contractor_id = $1 AND ($2::text IS NULL OR status = $2)
      ORDER BY site_name`,
    [req.user.contractorId, status]
  );
  res.json(rows);
});

const siteSchema = z.object({
  siteName: z.string().trim().min(2).max(150),
  siteAddress: z.string().trim().max(300).optional().or(z.literal('')),
});

// POST /api/sites
router.post('/', async (req, res) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Site name is required' });
  const { rows } = await query(
    `INSERT INTO sites (contractor_id, site_name, site_address) VALUES ($1, $2, $3)
     RETURNING site_id, site_name, site_address, status`,
    [req.user.contractorId, parsed.data.siteName, parsed.data.siteAddress || null]
  );
  res.status(201).json(rows[0]);
});

// PATCH /api/sites/:id   (edit name/address, or { "status": "inactive" })
router.patch('/:id', async (req, res) => {
  const parsed = siteSchema.partial().extend({ status: z.enum(['active', 'inactive']).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please check the form' });
  const d = parsed.data;
  // "AND contractor_id = $5" is the hotel key card: you can only change your own sites
  const { rows } = await query(
    `UPDATE sites SET site_name    = COALESCE($1, site_name),
                      site_address = COALESCE($2, site_address),
                      status       = COALESCE($3, status)
      WHERE site_id = $4 AND contractor_id = $5
      RETURNING site_id, site_name, site_address, status`,
    [d.siteName ?? null, d.siteAddress ?? null, d.status ?? null, Number(req.params.id), req.user.contractorId]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Site not found' });
  res.json(rows[0]);
});

export default router;