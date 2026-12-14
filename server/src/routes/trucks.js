import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

const cols = 'truck_id, registration_number, truck_name, make, model, year, vehicle_type, truck_status';

// GET /api/trucks?status=active
router.get('/', async (req, res) => {
  const status = ['active', 'in_service', 'inactive'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `SELECT ${cols} FROM trucks
      WHERE contractor_id = $1 AND ($2::text IS NULL OR truck_status = $2)
      ORDER BY registration_number`,
    [req.user.contractorId, status]
  );
  res.json(rows);
});

const truckSchema = z.object({
  // "123 abc" becomes "123ABC" so the same rego can't be saved twice in different styles
  registrationNumber: z.string().trim().transform(s => s.replace(/\s/g, '').toUpperCase()).pipe(z.string().min(2).max(10)),
  truckName: z.string().trim().max(50).optional().or(z.literal('')),
  make: z.string().trim().max(50).optional().or(z.literal('')),
  model: z.string().trim().max(50).optional().or(z.literal('')),
  year: z.number().int().min(1950).max(2100).optional(),
  vehicleType: z.string().trim().min(2).max(30),
});

// POST /api/trucks
router.post('/', async (req, res) => {
  const parsed = truckSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  try {
    const { rows } = await query(
      `INSERT INTO trucks (contractor_id, registration_number, truck_name, make, model, year, vehicle_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${cols}`,
      [req.user.contractorId, d.registrationNumber, d.truckName || null, d.make || null, d.model || null, d.year ?? null, d.vehicleType]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You already have a truck with that rego' });
    throw err;
  }
});

// PATCH /api/trucks/:id   (edit details, or { "truckStatus": "in_service" })
router.patch('/:id', async (req, res) => {
  const parsed = truckSchema.partial()
    .extend({ truckStatus: z.enum(['active', 'in_service', 'inactive']).optional() })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please check the form' });
  const d = parsed.data;
  try {
    const { rows } = await query(
      `UPDATE trucks SET registration_number = COALESCE($1, registration_number),
                         truck_name   = COALESCE($2, truck_name),
                         make         = COALESCE($3, make),
                         model        = COALESCE($4, model),
                         year         = COALESCE($5, year),
                         vehicle_type = COALESCE($6, vehicle_type),
                         truck_status = COALESCE($7, truck_status)
        WHERE truck_id = $8 AND contractor_id = $9
        RETURNING ${cols}`,
      [d.registrationNumber ?? null, d.truckName ?? null, d.make ?? null, d.model ?? null,
       d.year ?? null, d.vehicleType ?? null, d.truckStatus ?? null, Number(req.params.id), req.user.contractorId]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Truck not found' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You already have a truck with that rego' });
    throw err;
  }
});

export default router;