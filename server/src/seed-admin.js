import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 8) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in server/.env');
  process.exit(1);
}

const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_COST) || 12);

// ON CONFLICT DO NOTHING: running it twice won't create a second admin
const result = await pool.query(
  `INSERT INTO users (full_name, email, password_hash, role, must_change_password)
   VALUES ('Drivora Admin', $1, $2, 'admin', false)
   ON CONFLICT (email) DO NOTHING
   RETURNING user_id`,
  [email, hash]
);

console.log(result.rowCount ? `Admin created: ${email}` : `Admin already exists: ${email}`);
await pool.end();