import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth, requireRole, requirePasswordChanged } from '../middleware/auth.js';
import { minutesSql } from './time-entries.js';
import { saveInvoicePdf } from '../invoice-pdf.js';
import { redirectToFile } from '../storage.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const round2 = (n) => Math.round(n * 100) / 100;

function requireDriver(req, res, next) {
  if (!req.user?.driverId) return res.status(403).json({ message: 'Only drivers can use this' });
  next();
}

// An invoice plus its payment updates (oldest first)
const invoiceSql = `
  SELECT i.*, u.full_name AS driver_name,
         COALESCE((SELECT json_agg(json_build_object(
                     'eventId', e.event_id, 'kind', e.kind, 'expectedDate', e.expected_date,
                     'at', e.created_at, 'byRole', bu.role, 'byName', bu.full_name) ORDER BY e.created_at)
                     FROM payment_events e LEFT JOIN users bu ON bu.user_id = e.created_by
                    WHERE e.invoice_id = i.invoice_id), '[]') AS events
    FROM invoices i
    JOIN drivers d ON d.driver_id = i.driver_id
    JOIN users u ON u.user_id = d.user_id`;

// ================= Driver side =================

const sendSchema = z.object({
  invoiceNumber: z.string().trim().min(1).max(30),
  weekStart: isoDate,
  hourlyRate: z.number().positive().max(10000),
  gstRate: z.number().min(0).max(100),
  rateIncludesGst: z.boolean(),
});

// POST /api/invoices   send this week's invoice to my contractor.
// The server works out the hours and money itself from the time records:
// never trust totals sent by a browser.
router.post('/', requireDriver, async (req, res) => {
  const parsed = sendSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please check the invoice number, rate and GST', errors: parsed.error.flatten().fieldErrors });
  const d = parsed.data;

  const monday = await query(`SELECT extract(isodow FROM $1::date) = 1 AS ok`, [d.weekStart]);
  if (!monday.rows[0].ok) return res.status(400).json({ message: 'weekStart must be a Monday' });

  const p = (await query(
    `SELECT u.full_name, u.email, u.phone, d.abn, d.home_address, d.contractor_id,
            d.own_company_name, d.own_company_abn, d.own_company_acn, d.use_company_on_invoice,
            c.company_name, c.abn AS c_abn, c.acn AS c_acn, c.business_address
       FROM drivers d JOIN users u ON u.user_id = d.user_id JOIN contractors c ON c.contractor_id = d.contractor_id
      WHERE d.driver_id = $1`, [req.user.driverId])).rows[0];

  const useCompany = p.use_company_on_invoice && p.own_company_name;
  const from = useCompany
    ? { name: p.own_company_name, abn: p.own_company_abn, acn: p.own_company_acn, extra: `Driver: ${p.full_name}`, phone: p.phone, email: p.email }
    : { name: p.full_name, abn: p.abn, acn: null, extra: p.home_address, phone: p.phone, email: p.email };
  if (!from.abn) return res.status(400).json({ message: 'Add your ABN on your profile before sending an invoice' });
  const to = { name: p.company_name, abn: p.c_abn, acn: p.c_acn, address: p.business_address };

  const { rows: entries } = await query(
    `SELECT e.work_date, to_char(e.start_time, 'HH24:MI') AS start_time, to_char(e.end_time, 'HH24:MI') AS end_time,
            ${minutesSql} AS minutes
       FROM time_entries e
      WHERE e.driver_id = $1 AND e.work_date BETWEEN $2::date AND $2::date + 6 AND e.end_time IS NOT NULL
      ORDER BY e.work_date`,
    [req.user.driverId, d.weekStart]);
  if (entries.length === 0) return res.status(400).json({ message: 'There are no finished days in that week to invoice' });

  // The same sums as the invoice page
  const lines = entries.map(e => ({ ...e, amount: round2((e.minutes / 60) * d.hourlyRate) }));
  const lineTotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  const included = d.rateIncludesGst && d.gstRate > 0;
  const gst = included ? round2(lineTotal * d.gstRate / (100 + d.gstRate)) : round2(lineTotal * d.gstRate / 100);
  const total = included ? lineTotal : round2(lineTotal + gst);
  const totalMinutes = lines.reduce((s, l) => s + l.minutes, 0);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO invoices (driver_id, contractor_id, invoice_number, week_start, total_minutes, hourly_rate, gst_rate,
                             rate_includes_gst, subtotal, gst_amount, total, lines, from_details, to_details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING invoice_id`,
      [req.user.driverId, p.contractor_id, d.invoiceNumber, d.weekStart, totalMinutes, d.hourlyRate, d.gstRate,
       d.rateIncludesGst, round2(total - gst), gst, total, JSON.stringify(lines), JSON.stringify(from), JSON.stringify(to)]);
    await client.query(`INSERT INTO payment_events (invoice_id, kind, created_by) VALUES ($1, 'sent', $2)`,
      [rows[0].invoice_id, req.user.userId]);
    await client.query('COMMIT');
    const created = await query(`${invoiceSql} WHERE i.invoice_id = $1`, [rows[0].invoice_id]);
    // Keep a PDF copy of exactly what was sent. If storage is down, the invoice is still sent:
    // the PDF is made the first time someone downloads it instead.
    try { created.rows[0].pdf_path = await saveInvoicePdf(created.rows[0]); }
    catch (err) { console.error('Invoice PDF not saved yet:', err.message); }
    res.status(201).json(created.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      const which = err.constraint?.includes('week') ? 'You have already sent an invoice for that week' : 'You have already used that invoice number';
      return res.status(409).json({ message: which });
    }
    throw err;
  } finally {
    client.release();
  }
});

// GET /api/invoices/mine   my invoices and their payment updates
router.get('/mine', requireDriver, async (req, res) => {
  const { rows } = await query(`${invoiceSql} WHERE i.driver_id = $1 ORDER BY i.week_start`, [req.user.driverId]);
  res.json(rows);
});

// ================= Contractor side =================

// GET /api/invoices/team?driverId=5   invoices from one driver (or everyone)
router.get('/team', requireRole('contractor'), async (req, res) => {
  const driverId = req.query.driverId ? Number(req.query.driverId) : null;
  const { rows } = await query(
    `${invoiceSql} WHERE i.contractor_id = $1 AND ($2::int IS NULL OR i.driver_id = $2) ORDER BY i.week_start`,
    [req.user.contractorId, driverId]);
  res.json(rows);
});

// GET /api/invoices/team/count   invoices not paid yet (for the menu badge)
router.get('/team/count', requireRole('contractor'), async (req, res) => {
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM invoices WHERE contractor_id = $1 AND status <> 'paid'`, [req.user.contractorId]);
  res.json({ unpaidInvoices: rows[0].n });
});

const paymentSchema = z.object({
  status: z.enum(['paid', 'delayed']),
  expectedDate: isoDate.optional(),
});

// PATCH /api/invoices/:id/payment   mark paid, or delayed with an expected date
router.patch('/:id/payment', requireRole('contractor'), async (req, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose paid or delayed' });
  const { status, expectedDate } = parsed.data;
  if (status === 'delayed' && !expectedDate) return res.status(400).json({ message: 'Choose the date you expect to pay' });
  const id = Number(req.params.id);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE invoices SET status = $1::text, expected_date = $2::date, paid_at = CASE WHEN $1::text = 'paid' THEN now() ELSE NULL END
        WHERE invoice_id = $3 AND contractor_id = $4 AND status <> 'paid'
        RETURNING invoice_id`,
      [status, status === 'delayed' ? expectedDate : null, id, req.user.contractorId]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Invoice not found, or already paid' });
    }
    await client.query(`INSERT INTO payment_events (invoice_id, kind, expected_date, created_by) VALUES ($1, $2, $3, $4)`,
      [id, status, status === 'delayed' ? expectedDate : null, req.user.userId]);
    await client.query('COMMIT');
    const updated = await query(`${invoiceSql} WHERE i.invoice_id = $1`, [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// ================= Both =================

// GET /api/invoices/:id   one invoice, for the driver who sent it or the contractor it went to
router.get('/:id', async (req, res) => {
  const { rows } = await query(
    `${invoiceSql} WHERE i.invoice_id = $1 AND (i.driver_id = $2 OR i.contractor_id = $3)`,
    [Number(req.params.id), req.user.driverId ?? 0, req.user.role === 'contractor' ? req.user.contractorId : 0]);
  if (!rows[0]) return res.status(404).json({ message: 'Invoice not found' });
  res.json(rows[0]);
});

// GET /api/invoices/:id/pdf   downloads the saved PDF (made now if it's an older invoice)
router.get('/:id/pdf', async (req, res) => {
  const { rows } = await query(
    `${invoiceSql} WHERE i.invoice_id = $1 AND (i.driver_id = $2 OR i.contractor_id = $3)`,
    [Number(req.params.id), req.user.driverId ?? 0, req.user.role === 'contractor' ? req.user.contractorId : 0]);
  if (!rows[0]) return res.status(404).json({ message: 'Invoice not found' });
  const path = rows[0].pdf_path ?? await saveInvoicePdf(rows[0]);
  await redirectToFile(res, path, `${rows[0].invoice_number}.pdf`);
});

export default router;
