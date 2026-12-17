// Restore test: proves a backup zip really works, without touching your live data.
// It copies the database from the zip into a NEW local database called
// drivora_restore_test (in your local Docker Postgres) and counts the rows.
// Usage (from server/):  npm run restore-test -- ../backups/drivora-backup-....zip
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';

const TEST_DB = 'drivora_restore_test';
const zipArg = process.argv[2];
if (!zipArg || !existsSync(zipArg)) {
  console.error('Give the backup zip, for example:\n  npm run restore-test -- ../backups/drivora-backup-2026-12-17-1445.zip');
  process.exit(1);
}
const local = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(local.hostname)) {
  console.error('Stopped: DATABASE_URL is not your local database. This test only restores locally.');
  process.exit(1);
}

const work = mkdtempSync(path.join(tmpdir(), 'drivora-restore-'));
try {
  console.log('1/3 Opening the zip...');
  execFileSync('unzip', ['-q', path.resolve(zipArg), '-d', work]);
  const folder = path.join(work, readdirSync(work)[0]);
  const info = JSON.parse(readFileSync(path.join(folder, 'backup-info.json'), 'utf8'));

  console.log(`2/3 Making a fresh "${TEST_DB}" database...`);
  const admin = new pg.Client({ connectionString: local.toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();

  console.log('3/3 Restoring the database into it...');
  const target = new URL(local); target.pathname = '/' + TEST_DB;
  if (process.env.BACKUP_PG_DUMP === 'local') {
    execFileSync('pg_restore', ['--no-owner', '--no-privileges', '-d', target.toString(), path.join(folder, 'database.dump')], { stdio: 'inherit' });
  } else {
    const inDocker = new URL(target); inDocker.hostname = 'host.docker.internal';
    execFileSync('docker', ['run', '--rm', '-e', `RESTORE_URL=${inDocker}`, '-v', `${folder}:/in`, 'postgres:18',
      'sh', '-c', 'pg_restore --no-owner --no-privileges -d "$RESTORE_URL" /in/database.dump'], { stdio: 'inherit' });
  }

  const check = new pg.Client({ connectionString: target.toString() });
  await check.connect();
  console.log('\nRestore worked. Rows found in the backup:');
  for (const t of ['users', 'contractors', 'drivers', 'shifts', 'time_entries', 'invoices', 'run_sheets']) {
    const r = await check.query(`SELECT count(*)::int AS n FROM ${t}`).catch(() => null);
    if (r) console.log(`  ${t.padEnd(13)} ${r.rows[0].n}`);
  }
  await check.end();
  console.log(`  files in zip  ${info.files.count}`);
  console.log(`\nBackup made: ${info.createdAt}. Your live data was not touched.`);
} catch (e) {
  console.error('\nRestore test failed:', e.message, '\nIs Docker Desktop running?');
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
