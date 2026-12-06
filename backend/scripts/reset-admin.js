// Usage: node scripts/reset-admin.js <current-email> <new-password> [new-email]
import bcrypt from 'bcryptjs';
import { q, pool } from '../src/lib.js';

const [email, password, newEmail] = process.argv.slice(2);

if (!email || !password) {
  const users = await q('SELECT email, role, is_active FROM users ORDER BY created_at');
  console.log(users.length ? 'Existing users:' : 'No users yet. Run: npm run create-admin -- <email> <password> [name]');
  console.table(users);
  console.log('Usage: node scripts/reset-admin.js <current-email> <new-password> [new-email]');
  await pool.end();
  process.exit(0);
}

if (password.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }

const rows = await q(
  `UPDATE users SET password_hash=$2, email=COALESCE($3, email), is_active=TRUE
   WHERE email=$1 RETURNING email, role`,
  [email.toLowerCase(), await bcrypt.hash(password, 12), newEmail ? newEmail.toLowerCase() : null]);

if (!rows.length) {
  console.error(`No user with email "${email}". Existing users:`);
  console.table(await q('SELECT email, role, is_active FROM users ORDER BY created_at'));
  process.exit(1);
}
console.log('Updated:', rows[0]);
await pool.end();