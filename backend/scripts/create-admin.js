// Usage: node scripts/create-admin.js email password "Full Name"
import bcrypt from 'bcryptjs';
import { q, pool } from '../src/lib.js';

const [email, password, name = 'System Admin'] = process.argv.slice(2);
if (!email || !password) {
  console.error('Usage: node scripts/create-admin.js <email> <password> [name]');
  process.exit(1);
}
const [u] = await q(
  `INSERT INTO users(email,password_hash,full_name,role) VALUES($1,$2,$3,'system_admin') RETURNING id,email`,
  [email.toLowerCase(), await bcrypt.hash(password, 12), name]
);
console.log('System admin created:', u);
await pool.end();
