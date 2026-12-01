import { Router } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { q, wrap, auth, canManage, patch } from './lib.js';

const r = Router();
const tidParam = async (req) => req.params.id;
const tidOfPoll = async (req) => (await q('SELECT tournament_id FROM polls WHERE id=$1', [req.params.id]))[0]?.tournament_id;
const statusOf = (p) => {
  const now = Date.now();
  return now < new Date(p.starts_at) ? 'upcoming' : now < new Date(p.ends_at) ? 'open' : 'closed';
};

// Candidates: explicit list > players of the poll's match > all tournament players.
// Goalkeeper polls are limited to GK players.
async function candidatesOf(poll) {
  return q(
    `SELECT p.id, p.name_ar, p.name_en, p.photo_url, p.position, t.name_ar AS team_ar, t.name_en AS team_en
     FROM players p JOIN teams t ON t.id = p.team_id
     WHERE t.tournament_id = $1
       AND ( EXISTS (SELECT 1 FROM poll_candidates pc WHERE pc.poll_id = $2 AND pc.player_id = p.id)
          OR ( NOT EXISTS (SELECT 1 FROM poll_candidates WHERE poll_id = $2)
               AND ($3::uuid IS NULL OR t.id IN (SELECT home_team_id FROM matches WHERE id = $3
                                                UNION SELECT away_team_id FROM matches WHERE id = $3)) ) )
       AND ($4::text IS NULL OR p.position = $4)
     ORDER BY t.name_en, p.shirt_number`,
    [poll.tournament_id, poll.id, poll.match_id, poll.type === 'best_goalkeeper' ? 'GK' : null]);
}

const resultsOf = (pollId) => q(
  `SELECT p.id, p.name_ar, p.name_en, p.photo_url, count(v.id)::int AS votes
   FROM votes v JOIN players p ON p.id = v.player_id WHERE v.poll_id = $1
   GROUP BY p.id ORDER BY votes DESC, p.name_en`, [pollId]);

const pollSchema = z.object({
  type: z.enum(['best_player', 'best_goalkeeper', 'top_scorer', 'man_of_match', 'custom']),
  title_ar: z.string().min(1), title_en: z.string().min(1),
  match_id: z.string().uuid().optional(),
  starts_at: z.string().datetime().optional(),            // defaults to now
  ends_at: z.string().datetime().optional(),
  duration_hours: z.number().positive().max(24 * 90).optional(), // alternative to ends_at (hours or days*24)
  candidate_ids: z.array(z.string().uuid()).default([]),
}).refine((b) => b.ends_at || b.duration_hours, { message: 'ends_at or duration_hours required' });

// ---------- Admin ----------
r.post('/tournaments/:id/polls', auth, canManage(tidParam), wrap(async (req, res) => {
  const b = pollSchema.parse(req.body);
  if (b.type === 'man_of_match' && !b.match_id) return res.status(400).json({ error: 'match_id_required' });
  const start = b.starts_at ? new Date(b.starts_at) : new Date();
  const end = b.ends_at ? new Date(b.ends_at) : new Date(start.getTime() + b.duration_hours * 3600000);
  if (end <= start) return res.status(400).json({ error: 'invalid_window' });
  const [poll] = await q(
    `INSERT INTO polls(tournament_id,match_id,type,title_ar,title_en,starts_at,ends_at,created_by)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.params.id, b.match_id, b.type, b.title_ar, b.title_en, start, end, req.user.id]);
  for (const pid of b.candidate_ids)
    await q('INSERT INTO poll_candidates VALUES($1,$2) ON CONFLICT DO NOTHING', [poll.id, pid]);
  res.status(201).json({ ...poll, vote_url: `${process.env.PUBLIC_URL}/vote/${poll.public_token}` });
}));

r.get('/tournaments/:id/polls', auth, canManage(tidParam), wrap(async (req, res) => {
  const rows = await q(
    `SELECT po.*, (SELECT count(*)::int FROM votes v WHERE v.poll_id = po.id) AS total_votes
     FROM polls po WHERE tournament_id = $1 ORDER BY created_at DESC`, [req.params.id]);
  res.json(rows.map((p) => ({ ...p, status: statusOf(p), vote_url: `${process.env.PUBLIC_URL}/vote/${p.public_token}` })));
}));

// Extend or shorten a poll window / rename it
r.put('/polls/:id', auth, canManage(tidOfPoll), wrap(async (req, res) => {
  const b = z.object({ title_ar: z.string().optional(), title_en: z.string().optional(),
    starts_at: z.string().datetime().optional(), ends_at: z.string().datetime().optional() }).strict().parse(req.body);
  res.json(await patch('polls', req.params.id, b, ['title_ar', 'title_en', 'starts_at', 'ends_at']));
}));

// QR image that encodes the public voting link. ?format=svg|png (default png)
r.get('/polls/:id/qr', auth, canManage(tidOfPoll), wrap(async (req, res) => {
  const [p] = await q('SELECT public_token FROM polls WHERE id=$1', [req.params.id]);
  const url = `${process.env.PUBLIC_URL}/vote/${p.public_token}`;
  if (req.query.format === 'svg') return res.type('image/svg+xml').send(await QRCode.toString(url, { type: 'svg', margin: 2 }));
  res.type('image/png').send(await QRCode.toBuffer(url, { width: 600, margin: 2 }));
}));

r.get('/polls/:id/results', auth, canManage(tidOfPoll), wrap(async (req, res) => {
  res.json(await resultsOf(req.params.id));
}));

// Publish the winner as an award (idempotent). Ties need an explicit player_id.
r.post('/polls/:id/award', auth, canManage(tidOfPoll), wrap(async (req, res) => {
  const [poll] = await q('SELECT * FROM polls WHERE id=$1', [req.params.id]);
  if (statusOf(poll) !== 'closed') return res.status(409).json({ error: 'poll_not_closed' });
  if ((await q('SELECT 1 FROM awards WHERE poll_id=$1', [poll.id])).length) return res.status(409).json({ error: 'already_awarded' });
  const results = await resultsOf(poll.id);
  if (!results.length) return res.status(409).json({ error: 'no_votes' });
  const top = results.filter((x) => x.votes === results[0].votes);
  const chosen = req.body?.player_id ? top.find((x) => x.id === req.body.player_id) : top.length === 1 ? top[0] : null;
  if (!chosen) return res.status(409).json({ error: 'tie', tied: top });
  const [a] = await q(`INSERT INTO awards(tournament_id,poll_id,player_id,title_ar,title_en)
    VALUES($1,$2,$3,$4,$5) RETURNING *`, [poll.tournament_id, poll.id, chosen.id, poll.title_ar, poll.title_en]);
  res.status(201).json(a);
}));

// ---------- Public (reached by scanning the QR) ----------
r.get('/polls/public/:token', wrap(async (req, res) => {
  const [poll] = await q('SELECT * FROM polls WHERE public_token=$1', [req.params.token]);
  if (!poll) return res.status(404).json({ error: 'not_found' });
  const status = statusOf(poll);
  const out = { title_ar: poll.title_ar, title_en: poll.title_en, type: poll.type,
    starts_at: poll.starts_at, ends_at: poll.ends_at, status };
  if (status === 'open') out.candidates = await candidatesOf(poll);
  if (status === 'closed') out.results = await resultsOf(poll.id); // results are public only after closing
  res.json(out);
}));

const voteLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

// One vote per device per poll: a long-lived random cookie id is hashed with the poll id.
// (IP is not part of the hash on purpose: stadium/mobile networks share IPs, so it is only rate-limited.)
r.post('/polls/public/:token/vote', voteLimiter, wrap(async (req, res) => {
  const { player_id } = z.object({ player_id: z.string().uuid() }).parse(req.body);
  const [poll] = await q('SELECT * FROM polls WHERE public_token=$1', [req.params.token]);
  if (!poll) return res.status(404).json({ error: 'not_found' });
  if (statusOf(poll) !== 'open') return res.status(409).json({ error: 'poll_not_open' });
  if (!(await candidatesOf(poll)).some((c) => c.id === player_id)) return res.status(400).json({ error: 'invalid_candidate' });

  let vid = /(?:^|; )vid=([a-f0-9]{32})/.exec(req.headers.cookie || '')?.[1];
  if (!vid) {
    vid = crypto.randomBytes(16).toString('hex');
    res.cookie('vid', vid, { httpOnly: true, sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      secure: process.env.NODE_ENV === 'production', maxAge: 365 * 24 * 3600 * 1000 });
  }
  const voter_hash = crypto.createHash('sha256').update(`${vid}:${poll.id}:${process.env.JWT_SECRET}`).digest('hex');
  const rows = await q(
    'INSERT INTO votes(poll_id,player_id,voter_hash) VALUES($1,$2,$3) ON CONFLICT (poll_id, voter_hash) DO NOTHING RETURNING id',
    [poll.id, player_id, voter_hash]);
  if (!rows.length) return res.status(409).json({ error: 'already_voted' });
  res.status(201).json({ ok: true });
}));

export default r;
