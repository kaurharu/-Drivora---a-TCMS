import 'dotenv/config';
import pg from 'pg';

// Keep DATE columns as plain text like "2026-12-15" (no time, no time zone shift).
// 1082 is Postgres's internal number for the DATE type.
pg.types.setTypeParser(1082, (value) => value);

// A "pool" keeps a few connections open and shares them,
// like a taxi rank instead of calling a new taxi every time.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Small helper so other files can just write: await query(sql, values)
export const query = (text, params) => pool.query(text, params);