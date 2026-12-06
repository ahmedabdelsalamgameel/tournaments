import { Router } from 'express';
import { z } from 'zod';
import { q, pool, wrap, auth, canManage, patch } from './lib.js';
import { splitGroups, buildFixtures } from './draw.js';

const r = Router();
const tidParam = async (req) => req.params.id;
const tidOfMatch = async (req) => (await q('SELECT tournament_id FROM matches WHERE id=$1', [req.params.id]))[0]?.tournament_id;

const drawSchema = z.object({
  start_at: z.string().datetime(),
  interval_minutes: z.number().int().min(10).max(300).default(90),
  preview: z.boolean().default(true), // preview=true returns the draw without saving
});

// Random draw + group-stage fixtures. Admin reviews with preview=true, then confirms with preview=false.
r.post('/tournaments/:id/draw', auth, canManage(tidParam), wrap(async (req, res) => {
  const b = drawSchema.parse(req.body);
  const id = req.params.id;
  const [t] = await q('SELECT * FROM tournaments WHERE id=$1', [id]);
  if (!t) return res.status(404).json({ error: 'not_found' });
  const teams = await q('SELECT id, name_ar, name_en FROM teams WHERE tournament_id=$1', [id]);
  if (teams.length < t.groups_count * 2) return res.status(409).json({ error: 'not_enough_teams' });
  const venueIds = (await q('SELECT venue_id FROM tournament_venues WHERE tournament_id=$1', [id])).map((v) => v.venue_id);

  const groups = splitGroups(teams, t.groups_count);
  const fixtures = buildFixtures(groups, { startAt: b.start_at, intervalMin: b.interval_minutes, venueIds });
  const preview = { groups, fixtures };
  if (b.preview) return res.json({ saved: false, ...preview });

  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows: [fin] } = await c.query(
      "SELECT count(*)::int AS n FROM matches WHERE tournament_id=$1 AND status IN ('live','finished')", [id]);
    if (fin.n) { await c.query('ROLLBACK'); return res.status(409).json({ error: 'matches_already_played' }); }
    await c.query("DELETE FROM matches WHERE tournament_id=$1 AND stage='group'", [id]);
    for (const g of groups)
      await c.query('UPDATE teams SET group_label=$1 WHERE id = ANY($2::uuid[])', [g.label, g.teams.map((x) => x.id)]);
    for (const f of fixtures)
      await c.query(`INSERT INTO matches(tournament_id,stage,group_label,home_team_id,away_team_id,venue_id,kickoff_at)
        VALUES($1,'group',$2,$3,$4,$5,$6)`, [id, f.group_label, f.home_team_id, f.away_team_id, f.venue_id, f.kickoff_at]);
    await c.query('COMMIT');
    res.status(201).json({ saved: true, ...preview });
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}));

const matchSchema = z.object({
  home_score: z.number().int().min(0).nullable().optional(),
  away_score: z.number().int().min(0).nullable().optional(),
  status: z.enum(['scheduled', 'live', 'finished', 'postponed']).optional(),
  kickoff_at: z.string().datetime().optional(),
  venue_id: z.string().uuid().nullable().optional(),
  penalty_winner_id: z.string().uuid().nullable().optional(),
}).strict();

r.put('/matches/:id', auth, canManage(tidOfMatch), wrap(async (req, res) => {
  const b = matchSchema.parse(req.body);
  const [cur] = await q('SELECT * FROM matches WHERE id=$1', [req.params.id]);
  const merged = { ...cur, ...b };
  if (merged.status === 'finished' && (merged.home_score == null || merged.away_score == null))
    return res.status(400).json({ error: 'scores_required_to_finish' });
  const m = await patch('matches', req.params.id, b, ['home_score', 'away_score', 'status', 'kickoff_at', 'venue_id', 'penalty_winner_id']);
  res.json(m);
}));

r.post('/matches/:id/events', auth, canManage(tidOfMatch), wrap(async (req, res) => {
  const b = z.object({ player_id: z.string().uuid(), event_type: z.enum(['goal', 'assist', 'yellow', 'red']),
    minute: z.number().int().min(0).max(130).optional() }).parse(req.body);
  const [e] = await q('INSERT INTO match_events(match_id,player_id,event_type,minute) VALUES($1,$2,$3,$4) RETURNING *',
    [req.params.id, b.player_id, b.event_type, b.minute]);
  res.status(201).json(e);
}));

// Public group standings: 3 pts win, 1 draw; sorted by points, goal difference, goals for.
r.get('/tournaments/:id/standings', wrap(async (req, res) => {
  const teams = await q('SELECT id, name_ar, name_en, group_label FROM teams WHERE tournament_id=$1', [req.params.id]);
  const matches = await q(
    "SELECT * FROM matches WHERE tournament_id=$1 AND stage='group' AND status='finished'", [req.params.id]);
  const s = Object.fromEntries(teams.map((t) => [t.id, { ...t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 }]));
  for (const m of matches) {
    const h = s[m.home_team_id], a = s[m.away_team_id];
    h.p++; a.p++; h.gf += m.home_score; h.ga += m.away_score; a.gf += m.away_score; a.ga += m.home_score;
    if (m.home_score > m.away_score) { h.w++; a.l++; h.pts += 3; }
    else if (m.home_score < m.away_score) { a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  const rows = Object.values(s).map((x) => ({ ...x, gd: x.gf - x.ga }))
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf);
  const byGroup = {};
  for (const row of rows) (byGroup[row.group_label || '-'] ||= []).push(row);
  res.json(byGroup);
}));

export default r;
