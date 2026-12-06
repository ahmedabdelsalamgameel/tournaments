import { randomInt } from 'node:crypto';

// Unbiased Fisher-Yates shuffle using a CSPRNG.
export function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Random split into `n` groups labelled A, B, C...
export function splitGroups(teams, n) {
  const groups = Array.from({ length: n }, (_, i) => ({ label: String.fromCharCode(65 + i), teams: [] }));
  shuffle(teams).forEach((t, i) => groups[i % n].teams.push(t));
  return groups;
}

// Circle-method round robin. Returns an array of rounds, each a list of [home, away].
export function roundRobin(teams) {
  const t = [...teams];
  if (t.length % 2) t.push(null); // bye
  const n = t.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const round = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i], b = t[n - 1 - i];
      if (a && b) round.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(round);
    t.splice(1, 0, t.pop());
  }
  return rounds;
}

// Builds scheduled group-stage matches. Matches of the same round are played in parallel
// across venues; each slot lasts `intervalMin` minutes.
export function buildFixtures(groups, { startAt, intervalMin = 90, venueIds = [] }) {
  const perGroup = groups.map((g) => roundRobin(g.teams));
  const maxRounds = Math.max(...perGroup.map((r) => r.length));
  const out = [];
  for (let r = 0; r < maxRounds; r++) {
    groups.forEach((g, gi) => {
      for (const [home, away] of perGroup[gi][r] || []) out.push({ group: g.label, home, away });
    });
  }
  const parallel = Math.max(venueIds.length, 1);
  return out.map((m, k) => ({
    group_label: m.group,
    home_team_id: m.home.id,
    away_team_id: m.away.id,
    venue_id: venueIds.length ? venueIds[k % parallel] : null,
    kickoff_at: new Date(new Date(startAt).getTime() + Math.floor(k / parallel) * intervalMin * 60000).toISOString(),
  }));
}
