import { Router } from 'express';
import { z } from 'zod';
import { q, wrap, auth, canManage } from './lib.js';
import { stageFor, nextStage, STAGE_ORDER, seedOrder, pairsFromSeeds, winnerOf } from './knockout-logic.js';

const r = Router();

async function groupStandings(id) {
  const teams = await q('SELECT id, group_label FROM teams WHERE tournament_id=$1', [id]);
  const ms = await q("SELECT * FROM matches WHERE tournament_id=$1 AND stage='group'", [id]);
  const s = Object.fromEntries(teams.map((t) => [t.id, { id: t.id, g: t.group_label || '-', pts: 0, gf: 0, ga: 0 }]));
  for (const m of ms) {
    const h = s[m.home_team_id], a = s[m.away_team_id];
    h.gf += m.home_score; h.ga += m.away_score; a.gf += m.away_score; a.ga += m.home_score;
    if (m.home_score > m.away_score) h.pts += 3; else if (m.home_score < m.away_score) a.pts += 3; else { h.pts++; a.pts++; }
  }
  const by = {};
  Object.values(s).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf)
    .forEach((x) => (by[x.g] ??= []).push(x));
  return by;
}

// First call: builds the first knockout round from the group stage.
// Later calls: builds the next round from winners; after the final, sets champion + runner-up.
r.post('/tournaments/:id/knockout', auth, canManage(async (req) => req.params.id), wrap(async (req, res) => {
  const b = z.object({ qualifiers_per_group: z.number().int().min(1).default(2),
    start_at: z.string().datetime(), interval_minutes: z.number().int().min(10).default(90) }).parse(req.body);
  const id = req.params.id;
  const ko = await q("SELECT * FROM matches WHERE tournament_id=$1 AND stage = ANY($2) ORDER BY bracket_pos", [id, STAGE_ORDER]);
  let pairs, stage;
  if (!ko.length) {
    const grp = await q("SELECT status FROM matches WHERE tournament_id=$1 AND stage='group'", [id]);
    if (!grp.length || grp.some((m) => m.status !== 'finished')) return res.status(409).json({ error: 'group_stage_not_finished' });
    const quals = Object.values(await groupStandings(id)).map((g) => g.slice(0, b.qualifiers_per_group).map((x) => x.id));
    const seeds = seedOrder(quals);
    stage = stageFor(seeds.length);
    if (!stage) return res.status(400).json({ error: 'qualifiers_must_be_2_4_8_or_16', count: seeds.length });
    pairs = pairsFromSeeds(seeds);
  } else {
    const last = STAGE_ORDER.filter((s) => ko.some((m) => m.stage === s)).pop();
    const round = ko.filter((m) => m.stage === last);
    const winners = round.map(winnerOf);
    if (round.some((m) => m.status !== 'finished') || winners.some((w) => !w)) return res.status(409).json({ error: 'round_not_finished_or_penalty_winner_missing' });
    if (last === 'final') {
      const f = round[0], champ = winners[0];
      const runner = champ === f.home_team_id ? f.away_team_id : f.home_team_id;
      await q("UPDATE tournaments SET champion_team_id=$2, runner_up_team_id=$3, status='finished', updated_at=now() WHERE id=$1", [id, champ, runner]);
      return res.json({ finished: true, champion_team_id: champ, runner_up_team_id: runner });
    }
    stage = nextStage(last);
    pairs = [];
    for (let i = 0; i < winners.length; i += 2) pairs.push([winners[i], winners[i + 1]]);
  }
  const venues = (await q('SELECT venue_id FROM tournament_venues WHERE tournament_id=$1', [id])).map((v) => v.venue_id);
  const par = Math.max(venues.length, 1);
  const created = [];
  for (const [i, [h, a]] of pairs.entries()) {
    const kick = new Date(new Date(b.start_at).getTime() + Math.floor(i / par) * b.interval_minutes * 60000);
    const [m] = await q(`INSERT INTO matches(tournament_id,stage,home_team_id,away_team_id,venue_id,kickoff_at,bracket_pos)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [id, stage, h, a, venues.length ? venues[i % par] : null, kick, i]);
    created.push(m);
  }
  res.status(201).json({ stage, matches: created });
}));

export default r;
