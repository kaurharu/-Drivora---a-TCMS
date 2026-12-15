import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { rawFile, readUpload, sendFile } from '../files.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

// Drivers and contractors both add fuel, always for their own contractor's trucks
router.use((req, res, next) => {
  if (!req.user.contractorId || !['driver', 'contractor'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have access to this' });
  }
  next();
});

const TODAY = `(now() AT TIME ZONE 'Australia/Brisbane')::date`;

// GET /api/fuel/trucks   the trucks you can add fuel for
router.get('/trucks', async (req, res) => {
  const { rows } = await query(
    `SELECT truck_id, registration_number, truck_name FROM trucks
      WHERE contractor_id = $1 AND truck_status <> 'inactive' ORDER BY registration_number`,
    [req.user.contractorId]);
  res.json(rows);
});

// GET /api/fuel?truckId=1   the latest 50 fill-ups for one truck
router.get('/', async (req, res) => {
  const truckId = Number(req.query.truckId);
  if (!truckId) return res.status(400).json({ message: 'Pick a truck' });
  const { rows } = await query(
    `SELECT f.fuel_id, f.fuel_date, f.amount, f.litres, f.odometer, f.receipt_name,
            (f.receipt IS NOT NULL) AS has_receipt, u.full_name AS entered_by_name,
            (f.entered_by = $3) AS mine
       FROM fuel_entries f JOIN users u ON u.user_id = f.entered_by
      WHERE f.truck_id = $1 AND f.contractor_id = $2
      ORDER BY f.fuel_date DESC, f.created_at DESC
      LIMIT 50`,
    [truckId, req.user.contractorId, req.user.userId]);
  res.json(rows);
});

const fuelSchema = z.object({
  truckId: z.number().int().positive(),
  fuelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  amount: z.number().positive('Enter the amount from the receipt').max(100000),
  litres: z.number().positive().max(10000).nullable().optional(),
  odometer: z.number().int().min(0).max(10_000_000).nullable().optional(),
});

// POST /api/fuel   body: { truckId, fuelDate, amount, litres?, odometer? }
// The receipt (if any) goes up next with PUT /api/fuel/:id/receipt
router.post('/', async (req, res) => {
  const parsed = fuelSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const d = parsed.data;
  const { rows } = await query(
    `INSERT INTO fuel_entries (contractor_id, truck_id, entered_by, fuel_date, amount, litres, odometer)
     SELECT $1, t.truck_id, $3, $4::date, $5, $6, $7
       FROM trucks t
      WHERE t.truck_id = $2 AND t.contractor_id = $1
        AND $4::date BETWEEN ${TODAY} - 60 AND ${TODAY}
     RETURNING fuel_id`,
    [req.user.contractorId, d.truckId, req.user.userId, d.fuelDate, d.amount, d.litres ?? null, d.odometer ?? null]);
  if (!rows[0]) return res.status(400).json({ message: 'Pick one of your trucks and a date in the last 60 days (not the future)' });
  res.status(201).json({ fuelId: rows[0].fuel_id });
});

// PUT /api/fuel/:id/receipt   body: the file itself. Only the person who added it.
router.put('/:id/receipt', rawFile, async (req, res) => {
  const file = readUpload(req);
  if (file.error) return res.status(400).json({ message: file.error });
  const { rowCount } = await query(
    `UPDATE fuel_entries SET receipt_name = $1, receipt_type = $2, receipt = $3
      WHERE fuel_id = $4 AND entered_by = $5`,
    [file.name, file.type, file.data, req.params.id, req.user.userId]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

// GET /api/fuel/:id/receipt
router.get('/:id/receipt', async (req, res) => {
  const { rows } = await query(
    `SELECT receipt_name AS name, receipt_type AS type, receipt AS data
       FROM fuel_entries WHERE fuel_id = $1 AND contractor_id = $2 AND receipt IS NOT NULL`,
    [req.params.id, req.user.contractorId]);
  if (!rows[0]) return res.status(404).json({ message: 'Not found' });
  sendFile(res, rows[0]);
});

// DELETE /api/fuel/:id   the person who added it, or the contractor
router.delete('/:id', async (req, res) => {
  const { rowCount } = await query(
    `DELETE FROM fuel_entries WHERE fuel_id = $1 AND contractor_id = $2 AND (entered_by = $3 OR $4 = 'contractor')`,
    [req.params.id, req.user.contractorId, req.user.userId, req.user.role]);
  if (!rowCount) return res.status(404).json({ message: 'Not found' });
  res.status(204).end();
});

export default router;
