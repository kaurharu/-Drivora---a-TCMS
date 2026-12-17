import { createClient } from '@supabase/supabase-js';

// One private bucket ("drivora-files") with three folders: run-sheets/, photos/, invoices/.
// Only this server holds the secret key. Browsers get short-lived signed links instead.
const BUCKET = process.env.SUPABASE_BUCKET || 'drivora-files';
const LINK_SECONDS = 300; // a signed link works for 5 minutes

let client = null;
function storage() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    const err = new Error('File storage is not set up: add SUPABASE_URL and SUPABASE_SECRET_KEY');
    err.status = 500;
    err.publicMessage = 'File storage is not set up on the server yet (SUPABASE_URL / SUPABASE_SECRET_KEY missing)';
    throw err;
  }
  // Tidy the copied values: spaces, quotes or a trailing slash are easy to paste by accident
  const url = process.env.SUPABASE_URL.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY.trim().replace(/^["']|["']$/g, '');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    const err = new Error(`SUPABASE_URL looks wrong: it should look like https://abcd1234.supabase.co`);
    err.status = 500;
    err.publicMessage = 'File storage is set up wrongly on the server: SUPABASE_URL should look like https://abcd1234.supabase.co';
    throw err;
  }
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client.storage.from(BUCKET);
}

// An error the app can show as it is (the reason comes from Supabase, never the secret key)
function storageError(action, error) {
  const err = new Error(`${action}: ${error.message}`);
  err.status = 502;
  err.publicMessage = `${action}. File storage said: ${error.message}`;
  return err;
}

// Save a file. Returns its path.
export async function putFile(path, data, contentType) {
  let result;
  try { result = await storage().upload(path, data, { contentType, upsert: true }); }
  catch (e) { throw storageError('The file could not be saved', e); }
  if (result.error) throw storageError('The file could not be saved', result.error);
  return path;
}

// A link that opens the file for the next 5 minutes, then stops working
export async function fileLink(path, downloadName) {
  const { data, error } = await storage().createSignedUrl(path, LINK_SECONDS,
    downloadName ? { download: downloadName } : undefined);
  if (error) throw storageError('The file could not be opened', error);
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
