import { Router } from 'express';
import { z } from 'zod';
import { q, wrap, auth, canManage } from './lib.js';

const r = Router();
const tidOfPlayer = async (req) => (await q(
  'SELECT t.tournament_id FROM players p JOIN teams t ON t.id=p.team_id WHERE p.id=$1', [req.params.id]))[0]?.tournament_id;

r.get('/venues', wrap(async (_req, res) => res.json(await q('SELECT * FROM venues ORDER BY name_en'))));

r.post('/venues', auth, wrap(async (req, res) => {
  const b = z.object({ name_ar: z.string().min(1), name_en: z.string().min(1),
    address: z.string().optional(), map_url: z.string().url().optional() }).parse(req.body);
  const [v] = await q('INSERT INTO venues(name_ar,name_en,address,map_url) VALUES($1,$2,$3,$4) RETURNING *',
    [b.name_ar, b.name_en, b.address, b.map_url]);
  res.status(201).json(v);
}));

r.post('/players/:id/achievements', auth, canManage(tidOfPlayer), wrap(async (req, res) => {
  const b = z.object({ title_ar: z.string().min(1), title_en: z.string().min(1), year: z.number().int().optional() }).parse(req.body);
  const [a] = await q('INSERT INTO player_achievements(player_id,title_ar,title_en,year) VALUES($1,$2,$3,$4) RETURNING *',
    [req.params.id, b.title_ar, b.title_en, b.year]);
  res.status(201).json(a);
}));

export default r;
