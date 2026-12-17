import { createClient } from '@supabase/supabase-js';

// One private bucket ("drivora-files") with three folders: run-sheets/, photos/, invoices/.
// Only this server holds the secret key. Browsers get short-lived signed links instead.
const BUCKET = process.env.SUPABASE_BUCKET || 'drivora-files';
const LINK_SECONDS = 300; // a signed link works for 5 minutes

let client = null;
function storage() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    throw new Error('File storage is not set up: add SUPABASE_URL and SUPABASE_SECRET_KEY');
  }
  client ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client.storage.from(BUCKET);
}

// Save a file. Returns its path.
export async function putFile(path, data, contentType) {
  const { error } = await storage().upload(path, data, { contentType, upsert: true });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

// A link that opens the file for the next 5 minutes, then stops working
export async function fileLink(path, downloadName) {
  const { data, error } = await storage().createSignedUrl(path, LINK_SECONDS,
    downloadName ? { download: downloadName } : undefined);
  if (error) throw new Error(`Could not open the file: ${error.message}`);
  return data.signedUrl;
}

// Remove files (ignores paths that are empty)
export async function removeFiles(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const { error } = await storage().remove(list);
  if (error) console.error('Could not remove files:', error.message);
}

// Send the browser to the file. "private" stops shared caches from keeping the link.
export async function redirectToFile(res, path, downloadName) {
  const url = await fileLink(path, downloadName);
  res.set('Cache-Control', 'private, no-store');
  res.redirect(302, url);
}

// A random, unguessable part for file names
export const randomPart = () => crypto.randomUUID();
