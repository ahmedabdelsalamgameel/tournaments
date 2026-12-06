import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { q, pool, wrap, sign, auth, requireRole, canManage, patch } from './lib.js';
import matchesRouter from './matches.js';
import pollsRouter from './polls.js';
import extrasRouter from './extras.js';
import knockoutRouter from './knockout.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet(), cors({ origin: process.env.CORS_ORIGIN || true, credentials: true }), express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }));

const T_FIELDS = ['name_ar', 'name_en', 'description_ar', 'description_en', 'cover_url', 'start_date',
  'end_date', 'teams_count', 'groups_count', 'status', 'champion_team_id', 'runner_up_team_id'];
const tournamentSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name_ar: z.string().min(1), name_en: z.string().min(1),
  description_ar: z.string().optional(), description_en: z.string().optional(),
  cover_url: z.string().url().optional(),
  start_date: z.string().optional(), end_date: z.string().optional(),
  teams_count: z.number().int().min(2), groups_count: z.number().int().min(1).default(1),
  venue_ids: z.array(z.string().uuid()).default([]),
});
const teamSchema = z.object({
  name_ar: z.string().min(1), name_en: z.string().min(1), logo_url: z.string().url().optional(),
  description_ar: z.string().optional(), description_en: z.string().optional(),
});
const playerSchema = z.object({
  name_ar: z.string().min(1), name_en: z.string().min(1), photo_url: z.string().url().optional(),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']).optional(), shirt_number: z.number().int().optional(),
  rating: z.number().min(0).max(10).optional(), bio_ar: z.string().optional(), bio_en: z.string().optional(),
});
const tidOfTeam = async (req) => (await q('SELECT tournament_id FROM teams WHERE id=$1', [req.params.id]))[0]?.tournament_id;
const tidOfPlayer = async (req) => (await q(
  'SELECT t.tournament_id FROM players p JOIN teams t ON t.id=p.team_id WHERE p.id=$1', [req.params.id]))[0]?.tournament_id;
const tidParam = async (req) => req.params.id;

// ---------- Auth & admin management ----------
app.post('/api/auth/login', wrap(async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
  const [u] = await q('SELECT * FROM users WHERE email=$1 AND is_active', [email.toLowerCase()]);
  if (!u || !(await bcrypt.compare(password, u.password_hash))) return res.status(401).json({ error: 'invalid_credentials' });
  res.json({ token: sign(u), user: { id: u.id, email: u.email, full_name: u.full_name, role: u.role } });
}));

app.post('/api/admins', auth, requireRole('system_admin'), wrap(async (req, res) => {
  const b = z.object({ email: z.string().email(), password: z.string().min(8), full_name: z.string().min(1),
    tournament_ids: z.array(z.string().uuid()).default([]) }).parse(req.body);
  const [u] = await q(`INSERT INTO users(email,password_hash,full_name,role) VALUES($1,$2,$3,'tournament_admin')
    RETURNING id,email,full_name,role`, [b.email.toLowerCase(), await bcrypt.hash(b.password, 12), b.full_name]);
  for (const t of b.tournament_ids)
    await q('INSERT INTO tournament_admins VALUES($1,$2) ON CONFLICT DO NOTHING', [t, u.id]);
  res.status(201).json(u);
}));

// ---------- Public reads ----------
app.get('/api/tournaments', wrap(async (req, res) => {
  const st = req.query.status;
  res.json(await q(`SELECT t.*, c.name_ar AS champion_name_ar, c.name_en AS champion_name_en
    FROM tournaments t LEFT JOIN teams c ON c.id=t.champion_team_id
    WHERE ($1::tournament_status IS NULL OR t.status=$1) ORDER BY t.start_date DESC NULLS LAST`, [st || null]));
}));

app.get('/api/tournaments/:slug', wrap(async (req, res) => {
  const [t] = await q('SELECT * FROM tournaments WHERE slug=$1', [req.params.slug]);
  if (!t) return res.status(404).json({ error: 'not_found' });
  const [teams, venues, matches] = await Promise.all([
    q('SELECT * FROM teams WHERE tournament_id=$1 ORDER BY group_label, name_en', [t.id]),
    q('SELECT v.* FROM venues v JOIN tournament_venues tv ON tv.venue_id=v.id WHERE tv.tournament_id=$1', [t.id]),
    q('SELECT * FROM matches WHERE tournament_id=$1 ORDER BY kickoff_at', [t.id]),
  ]);
  res.json({ ...t, teams, venues, matches });
}));

app.get('/api/teams/:id', wrap(async (req, res) => {
  const [team] = await q('SELECT * FROM teams WHERE id=$1', [req.params.id]);
  if (!team) return res.status(404).json({ error: 'not_found' });
  const [players, matches] = await Promise.all([
    q('SELECT * FROM players WHERE team_id=$1 ORDER BY shirt_number', [team.id]),
    q(`SELECT m.*, v.name_ar AS venue_ar, v.name_en AS venue_en,
       (SELECT name_ar FROM teams WHERE id=m.home_team_id) AS home_ar, (SELECT name_en FROM teams WHERE id=m.home_team_id) AS home_en,
       (SELECT name_ar FROM teams WHERE id=m.away_team_id) AS away_ar, (SELECT name_en FROM teams WHERE id=m.away_team_id) AS away_en FROM matches m
       LEFT JOIN venues v ON v.id=m.venue_id
       WHERE m.home_team_id=$1 OR m.away_team_id=$1 ORDER BY m.kickoff_at`, [team.id]),
  ]);
  res.json({ ...team, players, matches });
}));

app.get('/api/players/:id', wrap(async (req, res) => {
  const [p] = await q('SELECT * FROM players WHERE id=$1', [req.params.id]);
  if (!p) return res.status(404).json({ error: 'not_found' });
  const [achievements, awards] = await Promise.all([
    q('SELECT * FROM player_achievements WHERE player_id=$1 ORDER BY year DESC', [p.id]),
    q('SELECT * FROM awards WHERE player_id=$1', [p.id]),
  ]);
  res.json({ ...p, achievements, awards });
}));

// ---------- Admin writes ----------
app.post('/api/tournaments', auth, wrap(async (req, res) => {
  const b = tournamentSchema.parse(req.body);
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows: [t] } = await c.query(
      `INSERT INTO tournaments(slug,name_ar,name_en,description_ar,description_en,cover_url,start_date,end_date,
       teams_count,groups_count,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [b.slug, b.name_ar, b.name_en, b.description_ar, b.description_en, b.cover_url, b.start_date, b.end_date,
        b.teams_count, b.groups_count, req.user.id]);
    await c.query('INSERT INTO tournament_admins VALUES($1,$2) ON CONFLICT DO NOTHING', [t.id, req.user.id]);
    for (const v of b.venue_ids) await c.query('INSERT INTO tournament_venues VALUES($1,$2)', [t.id, v]);
    await c.query('COMMIT');
    res.status(201).json(t);
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}));

app.put('/api/tournaments/:id', auth, canManage(tidParam), wrap(async (req, res) => {
  const t = await patch('tournaments', req.params.id, { ...req.body, updated_at: undefined }, T_FIELDS);
  if (!t) return res.status(400).json({ error: 'nothing_to_update' });
  await q('UPDATE tournaments SET updated_at=now() WHERE id=$1', [t.id]);
  res.json(t);
}));

// Deletion: system admin only
app.delete('/api/tournaments/:id', auth, requireRole('system_admin'), wrap(async (req, res) => {
  await q('DELETE FROM tournaments WHERE id=$1', [req.params.id]);
  res.status(204).end();
}));

app.post('/api/tournaments/:id/teams', auth, canManage(tidParam), wrap(async (req, res) => {
  const b = teamSchema.parse(req.body);
  const [{ n }] = await q('SELECT count(*)::int AS n FROM teams WHERE tournament_id=$1', [req.params.id]);
  const [{ teams_count }] = await q('SELECT teams_count FROM tournaments WHERE id=$1', [req.params.id]);
  if (n >= teams_count) return res.status(409).json({ error: 'teams_limit_reached' });
  const [t] = await q(`INSERT INTO teams(tournament_id,name_ar,name_en,logo_url,description_ar,description_en)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING *`, [req.params.id, b.name_ar, b.name_en, b.logo_url, b.description_ar, b.description_en]);
  res.status(201).json(t);
}));

app.put('/api/teams/:id', auth, canManage(tidOfTeam), wrap(async (req, res) => {
  res.json(await patch('teams', req.params.id, req.body, ['name_ar', 'name_en', 'logo_url', 'description_ar', 'description_en']));
}));

app.post('/api/teams/:id/players', auth, canManage(tidOfTeam), wrap(async (req, res) => {
  const b = playerSchema.parse(req.body);
  const [p] = await q(`INSERT INTO players(team_id,name_ar,name_en,photo_url,position,shirt_number,rating,bio_ar,bio_en)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.params.id, b.name_ar, b.name_en, b.photo_url, b.position, b.shirt_number, b.rating, b.bio_ar, b.bio_en]);
  res.status(201).json(p);
}));

app.put('/api/players/:id', auth, canManage(tidOfPlayer), wrap(async (req, res) => {
  res.json(await patch('players', req.params.id, req.body,
    ['name_ar', 'name_en', 'photo_url', 'position', 'shirt_number', 'rating', 'bio_ar', 'bio_en']));
}));

app.delete('/api/players/:id', auth, canManage(tidOfPlayer), wrap(async (req, res) => {
  await q('DELETE FROM players WHERE id=$1', [req.params.id]);
  res.status(204).end();
}));

app.use('/api', matchesRouter);
app.use('/api', pollsRouter);
app.use('/api', extrasRouter);
app.use('/api', knockoutRouter);

// ---------- Errors ----------
app.use((err, req, res, _next) => {
  if (err instanceof z.ZodError) return res.status(400).json({ error: 'validation', details: err.issues });
  if (err.code === '23505') return res.status(409).json({ error: 'duplicate' });
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

app.listen(process.env.PORT || 4000, () => console.log('API running'));
