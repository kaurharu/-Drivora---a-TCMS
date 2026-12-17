import express from 'express';

// Accept one file sent as the raw request body (not JSON).
// The browser shrinks photos first, so most files are 200 to 600 KB.
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB, the same limit as the Supabase bucket
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const rawFile = express.raw({ type: FILE_TYPES, limit: MAX_FILE_BYTES });

// Checks the upload and returns { name, type, data }, or an error message.
export function readUpload(req) {
  const type = (req.headers['content-type'] || '').split(';')[0];
  if (!FILE_TYPES.includes(type)) return { error: 'Use a photo (JPG, PNG, WebP) or a PDF' };
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return { error: 'No file was sent' };
  // Check the first bytes too: the browser's "type" can be wrong or faked
  const head = req.body.subarray(0, 4).toString('hex');
  const looksRight = type === 'application/pdf' ? head === '25504446'          // %PDF
    : type === 'image/png' ? head === '89504e47'
    : type === 'image/jpeg' ? head.startsWith('ffd8')
    : req.body.subarray(8, 12).toString() === 'WEBP';
  if (!looksRight) return { error: 'That file does not match its type' };
  const raw = decodeURIComponent(req.headers['x-file-name'] || 'file');
  const name = raw.replace(/[^\w.\- ]/g, '_').slice(0, 120) || 'file';
  return { name, type, data: req.body };
}

// Send a stored file back to the browser
export function sendFile(res, { name, type, data }) {
  res.set('Content-Type', type);
  res.set('Content-Disposition', `inline; filename="${name}"`);
  res.set('Cache-Control', 'private, max-age=300');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(data);
}
