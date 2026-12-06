import test from 'node:test';
import assert from 'node:assert/strict';
import { splitGroups, roundRobin, buildFixtures, shuffle } from '../src/draw.js';
import { stageFor, seedOrder, pairsFromSeeds, winnerOf } from '../src/knockout-logic.js';

const teams = (n) => Array.from({ length: n }, (_, i) => ({ id: 't' + i }));

test('shuffle keeps all items', () => assert.deepEqual(shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]));
test('splitGroups is balanced with no duplicates', () => {
  const g = splitGroups(teams(8), 2);
  assert.deepEqual(g.map((x) => x.teams.length), [4, 4]);
  assert.equal(new Set(g.flatMap((x) => x.teams.map((t) => t.id))).size, 8);
});
test('roundRobin: every pair plays exactly once', () => {
  const pairs = roundRobin(teams(5)).flat().map(([a, b]) => [a.id, b.id].sort().join('-'));
  assert.equal(pairs.length, 10);
  assert.equal(new Set(pairs).size, 10);
});
test('buildFixtures alternates venues and shares kickoff slots', () => {
  const f = buildFixtures(splitGroups(teams(4), 1), { startAt: '2026-01-01T10:00:00Z', intervalMin: 60, venueIds: ['v1', 'v2'] });
  assert.equal(f.length, 6);
  assert.equal(f[0].kickoff_at, f[1].kickoff_at);
  assert.notEqual(f[0].venue_id, f[1].venue_id);
});
test('knockout pairing: A1-B2 and B1-A2', () => {
  const seeds = seedOrder([['A1', 'A2'], ['B1', 'B2']]);
  assert.deepEqual(pairsFromSeeds(seeds), [['A1', 'B2'], ['B1', 'A2']]);
  assert.equal(stageFor(4), 'semi');
  assert.equal(stageFor(6), undefined);
});
test('winnerOf uses score then penalties', () => {
  assert.equal(winnerOf({ home_team_id: 'h', away_team_id: 'a', home_score: 2, away_score: 1 }), 'h');
  assert.equal(winnerOf({ home_team_id: 'h', away_team_id: 'a', home_score: 1, away_score: 1 }), null);
  assert.equal(winnerOf({ home_team_id: 'h', away_team_id: 'a', home_score: 1, away_score: 1, penalty_winner_id: 'a' }), 'a');
});
