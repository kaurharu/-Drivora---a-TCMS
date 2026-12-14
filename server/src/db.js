import 'dotenv/config';
import pg from 'pg';

// A "pool" keeps a few connections open and shares them,
// like a taxi rank instead of calling a new taxi every time.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Small helper so other files can just write: await query(sql, values)
export const query = (text, params) => pool.query(text, params);