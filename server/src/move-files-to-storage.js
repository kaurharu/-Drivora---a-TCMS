// One-time move: copies run sheets and profile photos that are still inside Neon into
// Supabase Storage, and makes PDFs for invoices sent before PDFs existed.
// Safe to run again: it only touches rows that haven't been moved yet.
//   node --env-file=.env --env-file=.env.neon src/move-files-to-storage.js
import { pool, query } from './db.js';
import { putFile, randomPart } from './storage.js';
import { saveInvoicePdf } from './invoice-pdf.js';

const ext = (type) => type === 'application/pdf' ? 'pdf' : type.split('/')[1].replace('jpeg', 'jpg');

const sheets = await query(`SELECT run_sheet_id, driver_id, contractor_id, work_date, mime_type, data
                              FROM run_sheets WHERE storage_path IS NULL AND data IS NOT NULL`);
for (const r of sheets.rows) {
  const path = `run-sheets/${r.contractor_id}/${r.driver_id}/${r.work_date}-${randomPart()}.${ext(r.mime_type)}`;
  await putFile(path, r.data, r.mime_type);
  await query('UPDATE run_sheets SET storage_path = $1, data = NULL WHERE run_sheet_id = $2', [path, r.run_sheet_id]);
}
console.log(`Run sheets moved: ${sheets.rowCount}`);

const photos = await query(`SELECT user_id, photo FROM users WHERE photo_path IS NULL AND photo LIKE 'data:image/%'`);
for (const u of photos.rows) {
  const [, type, base64] = u.photo.match(/^data:(image\/\w+);base64,(.+)$/) ?? [];
  if (!type) continue;
  const path = `photos/${u.user_id}/${randomPart()}.${ext(type)}`;
  await putFile(path, Buffer.from(base64, 'base64'), type);
  await query('UPDATE users SET photo_path = $1, photo_updated_at = now(), photo = NULL WHERE user_id = $2', [path, u.user_id]);
}
console.log(`Profile photos moved: ${photos.rowCount}`);

const invoices = await query('SELECT * FROM invoices WHERE pdf_path IS NULL');
for (const inv of invoices.rows) await saveInvoicePdf(inv);
console.log(`Invoice PDFs made: ${invoices.rowCount}`);

await pool.end();
