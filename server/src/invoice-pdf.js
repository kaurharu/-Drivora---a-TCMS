import PDFDocument from 'pdfkit';
import { query } from './db.js';
import { putFile, randomPart } from './storage.js';

const money = (n) => Number(n).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const abn = (v) => v ? String(v).replace(/(\d{2})(\d{3})(\d{3})(\d{3})/, '$1 $2 $3 $4') : '';
const acn = (v) => v ? String(v).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : '';
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const hoursText = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}m` : ''}`;

// Draws the invoice exactly as it was sent (from the saved copy) and returns the PDF bytes
export function invoicePdf(inv) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: inv.invoice_number } });
    const parts = [];
    doc.on('data', (c) => parts.push(c));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);

    const from = inv.from_details ?? {};
    const to = inv.to_details ?? {};
    const gstRate = Number(inv.gst_rate);
    const included = inv.rate_includes_gst && gstRate > 0;
    const left = 50, right = 545, grey = '#475569', ink = '#0F172A';

    // Heading (left) and the driver's details (right)
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(22).text(gstRate > 0 ? 'Tax Invoice' : 'Invoice', left, 50);
    doc.font('Helvetica').fontSize(10).fillColor(grey)
      .text(`Issued ${new Date(inv.sent_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Brisbane' })}`)
      .text(`Work week ${day(inv.week_start)} – ${day(addDays(inv.week_start, 6))}`);

    const fromLines = [from.abn && `ABN ${abn(from.abn)}`, from.acn && `ACN ${acn(from.acn)}`, from.extra, from.phone, from.email].filter(Boolean);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(ink).text(from.name ?? '', 300, 50, { width: 245, align: 'right' });
    doc.font('Helvetica').fontSize(10).fillColor(grey).text(fromLines.join('\n'), 300, doc.y, { width: 245, align: 'right' });

    // Bill to
    let y = Math.max(doc.y, 120) + 20;
    doc.moveTo(left, y).lineTo(right, y).strokeColor('#E2E8F0').stroke();
    y += 12;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(grey).text('BILL TO', left, y);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(ink).text(to.name ?? '', left, y + 12);
    doc.font('Helvetica').fontSize(10).fillColor(grey)
      .text([`ABN ${abn(to.abn)}${to.acn ? ` · ACN ${acn(to.acn)}` : ''}`, to.address].filter(Boolean).join('\n'));

    // Table
    const cols = [left, 140, 255, 330, 435];          // Date, Times, Hours, Rate, Amount
    const row = (cells, yy, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(ink);
      cells.forEach((c, i) => {
        const x = cols[i], w = (cols[i + 1] ?? right) - x;
        doc.text(c, x, yy, { width: w - 6, align: i >= 2 ? 'right' : 'left' });
      });
    };
    y = doc.y + 24;
    row(['Date', 'Times', 'Hours', `Rate${included ? ' (incl. GST)' : ''}`, `Amount${included ? ' (incl. GST)' : ''}`], y, true);
    y += 18; doc.moveTo(left, y).lineTo(right, y).strokeColor(ink).stroke(); y += 6;
    for (const l of inv.lines ?? []) {
      row([day(l.work_date), `${l.start_time} – ${l.end_time}`, (l.minutes / 60).toFixed(2), money(inv.hourly_rate), money(l.amount)], y);
      y += 18;
      if (y > 720) { doc.addPage(); y = 50; }
    }
    y += 4; doc.moveTo(left, y).lineTo(right, y).strokeColor('#E2E8F0').stroke(); y += 8;

    const total = (label, value, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 10).fillColor(ink);
      doc.text(label, left, y, { width: 380 });
      doc.text(value, 380, y, { width: right - 380 - 6, align: 'right' });
      y += bold ? 22 : 16;
    };
    total(`${gstRate > 0 ? 'Amount before GST' : 'Subtotal'} (${hoursText(inv.total_minutes)})`, money(inv.subtotal));
    if (gstRate > 0) total(`GST (${gstRate}%)${included ? ', included in the rate' : ''}`, money(inv.gst_amount));
    doc.moveTo(left, y).lineTo(right, y).strokeColor(ink).lineWidth(1.5).stroke(); y += 8;
    total(`Total${gstRate > 0 ? ' (incl. GST)' : ''}`, money(inv.total), true);

    doc.font('Helvetica').fontSize(8).fillColor(grey).text('Created with Drivora', left, y + 20);
    doc.end();
  });
}

// Make the PDF, store it in Supabase, and remember where it is. Returns the path.
export async function saveInvoicePdf(inv) {
  const pdf = await invoicePdf(inv);
  const safeNumber = String(inv.invoice_number).replace(/[^\w-]/g, '_');
  const path = `invoices/${inv.contractor_id}/${inv.driver_id}/${safeNumber}-${randomPart()}.pdf`;
  await putFile(path, pdf, 'application/pdf');
  await query('UPDATE invoices SET pdf_path = $1 WHERE invoice_id = $2', [path, inv.invoice_id]);
  return path;
}
