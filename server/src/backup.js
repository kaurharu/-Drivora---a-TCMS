// Backup: saves the live Neon database and every file in the Supabase bucket
// into one dated zip on this computer.
//   npm run backup          (run inside the server folder)
// Saves to ../backups by default. To save somewhere else, such as a hard drive:
//   BACKUP_DIR="/Volumes/MyDrive/drivora-backups" npm run backup
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const need = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing ${missing.join(', ')}. Run it with: npm run backup`);
  process.exit(1);
}

const outDir = path.resolve(process.env.BACKUP_DIR || '../backups');
const parent = path.dirname(outDir);
if (!fs.existsSync(parent)) {
  console.error(`Can't find ${parent}. Is the drive plugged in?`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// drivora-backup-2026-12-17-1430 (Brisbane time)
const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'Australia/Brisbane' })
  .slice(0, 16).replace(' ', '-').replace(':', '');
const name = `drivora-backup-${stamp}`;
const work = path.join(outDir, name);
fs.mkdirSync(path.join(work, 'files'), { recursive: true });

// ---------- 1. The database ----------
// pg_dump runs inside Docker, so nothing needs installing on the Mac.
// "-Fc" is Postgres's own compressed format, which pg_restore reads back.
console.log('1/3 Saving the database...');
const dump = process.env.BACKUP_PG_DUMP === 'local'
  ? spawnSync('pg_dump', ['-Fc', '-f', path.join(work, 'database.dump'), process.env.DATABASE_URL], { stdio: 'inherit' })
  : spawnSync('docker', ['run', '--rm', '-e', 'DATABASE_URL', '-v', `${work}:/out`, 'postgres:18',
      'sh', '-c', 'pg_dump -Fc -f /out/database.dump "$DATABASE_URL"'], { stdio: 'inherit', env: process.env });
if (dump.status !== 0) {
  console.error('The database could not be saved. Is Docker Desktop running?');
  fs.rmSync(work, { recursive: true, force: true });
  process.exit(1);
}
const dbSize = fs.statSync(path.join(work, 'database.dump')).size;

// ---------- 2. The files ----------
console.log('2/3 Saving the files from Supabase...');
const bucket = process.env.SUPABASE_BUCKET || 'drivora-files';
const store = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from(bucket);

// Supabase lists one folder at a time, so walk through every folder
async function listAll(prefix = '') {
  const found = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await store.list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`Could not list ${prefix || 'the bucket'}: ${error.message}`);
    for (const item of data) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) found.push(...await listAll(full));   // a folder
      else found.push(full);                                       // a file
    }
    if (data.length < 1000) return found;
  }
}

let fileCount = 0;
let fileBytes = 0;
for (const file of await listAll()) {
  const { data, error } = await store.download(file);
  if (error) { console.warn(`  skipped ${file}: ${error.message}`); continue; }
  const bytes = Buffer.from(await data.arrayBuffer());
  const target = path.join(work, 'files', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  fileCount += 1;
  fileBytes += bytes.length;
}

fs.writeFileSync(path.join(work, 'backup-info.json'), JSON.stringify({
  createdAt: new Date().toISOString(),
  database: { file: 'database.dump', bytes: dbSize },
  files: { bucket, count: fileCount, bytes: fileBytes },
}, null, 2));

// ---------- 3. One zip ----------
console.log('3/3 Making the zip...');
const zip = spawnSync('zip', ['-qr', `${name}.zip`, name], { cwd: outDir, stdio: 'inherit' });
if (zip.status !== 0) { console.error('Could not make the zip.'); process.exit(1); }
fs.rmSync(work, { recursive: true, force: true });

const mb = (n) => (n / 1024 / 1024).toFixed(1);
const zipPath = path.join(outDir, `${name}.zip`);
console.log(`\nBackup saved: ${zipPath}`);
console.log(`  Database: ${mb(dbSize)} MB   Files: ${fileCount} (${mb(fileBytes)} MB)   Zip: ${mb(fs.statSync(zipPath).size)} MB`);
