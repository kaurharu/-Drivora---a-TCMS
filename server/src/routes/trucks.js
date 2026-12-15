import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('contractor'), requirePasswordChanged);

// Every column we send back, plus "days left" counters for rego and service (Brisbane time)
const cols = `truck_id, registration_number, truck_name, make, model, year, vehicle_type, truck_status,
  rego_expiry, service_due, truck_notes,
  rego_expiry - (now() AT TIME ZONE 'Australia/Brisbane')::date AS rego_days_left,
  service_due - (now() AT TIME ZONE 'Australia/Brisbane')::date AS service_days_left`;

router.get('/', async (req, res) => {
  const status = ['active', 'in_service', 'inactive'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await query(
    `SELECT ${cols} FROM trucks
      WHERE contractor_id = $1 AND ($2::text IS NULL OR truck_status = $2)
      ORDER BY registration_number`,
    [req.user.contractorId, status]);
  res.json(rows);
});

const optText = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal(''));

const truckSchema = z.object({
  registrationNumber: z.string().trim().transform(s => s.replace(/\s/g, '').toUpperCase()).pipe(z.string().min(2).max(10)),
  truckName: optText(50),
  make: optText(50),
  model: optText(50),
  year: z.number().int().min(1950).max(2100).optional().nullable(),
  vehicleType: z.string().trim().min(2).max(30),
  regoExpiry: optDate,
  serviceDue: optDate,
  truckNotes: optText(1000),
});

router.post('/', async (req, res) => {
  const parsed = truckSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const d = parsed.data;
  try {
    const { rows } = await query(
      `INSERT INTO trucks (contractor_id, registration_number, truck_name, make, model, year, vehicle_type,
                           rego_expiry, service_due, truck_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${cols}`,
      [req.user.contractorId, d.registrationNumber, d.truckName || null, d.make || null, d.model || null, d.year ?? null,
       d.vehicleType, d.regoExpiry || null, d.serviceDue || null, d.truckNotes || null]);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You already have a truck with that rego' });
    throw err;
  }
});

// PATCH /api/trucks/:id   Send only the fields you want to change.
// An empty string clears a field (for example, removing the notes).
const COLUMN = {
  registrationNumber: 'registration_number', truckName: 'truck_name', make: 'make', model: 'model', year: 'year',
  vehicleType: 'vehicle_type', truckStatus: 'truck_status', regoExpiry: 'rego_expiry', serviceDue: 'service_due', truckNotes: 'truck_notes',
};

router.patch('/:id', async (req, res) => {
  const parsed = truckSchema.partial()
    .extend({ truckStatus: z.enum(['active', 'in_service', 'inactive']).optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please check the form', errors: parsed.error.flatten().fieldErrors });
  }
  const sets = [];
  const values = [];
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined || !COLUMN[key]) continue;
    values.push(value === '' ? null : value);
    sets.push(`${COLUMN[key]} = $${values.length}`);       // e.g. "truck_notes = $3"
  }
  if (sets.length === 0) return res.status(400).json({ message: 'Nothing to change' });

  values.push(Number(req.params.id), req.user.contractorId);
  try {
    const { rows } = await query(
      `UPDATE trucks SET ${sets.join(', ')}
        WHERE truck_id = $${values.length - 1} AND contractor_id = $${values.length}
        RETURNING ${cols}`,
      values);
    if (!rows[0]) return res.status(404).json({ message: 'Truck not found' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'You already have a truck with that rego' });
    throw err;
  }
});

export default router;
