import 'dotenv/config';
import pg from 'pg';
import jwt from 'jsonwebtoken';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const q = (text, params = []) => pool.query(text, params).then((r) => r.rows);
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const sign = (u) =>
  jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '12h' });

export function auth(req, res, next) {
  try {
    req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'forbidden' });

// Allows system admins, or tournament admins assigned to the tournament.
// `getTid(req)` resolves the tournament id for the current request.
export const canManage = (getTid) =>
  wrap(async (req, res, next) => {
    if (req.user.role === 'system_admin') return next();
    const tid = await getTid(req);
    if (!tid) return res.status(404).json({ error: 'not_found' });
    const r = await q('SELECT 1 FROM tournament_admins WHERE tournament_id=$1 AND user_id=$2', [tid, req.user.id]);
    return r.length ? next() : res.status(403).json({ error: 'forbidden' });
  });

// Builds a safe dynamic UPDATE from a whitelist of fields.
export async function patch(table, id, body, fields) {
  const keys = fields.filter((f) => body[f] !== undefined);
  if (!keys.length) return null;
  const sets = keys.map((k, i) => `${k}=$${i + 2}`).join(', ');
  const rows = await q(`UPDATE ${table} SET ${sets} WHERE id=$1 RETURNING *`, [id, ...keys.map((k) => body[k])]);
  return rows[0] || null;
}
