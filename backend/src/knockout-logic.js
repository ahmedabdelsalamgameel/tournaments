export const stageFor = (n) => ({ 2: 'final', 4: 'semi', 8: 'quarter', 16: 'round_of_16' })[n];
export const nextStage = (s) => ({ round_of_16: 'quarter', quarter: 'semi', semi: 'final' })[s];
export const STAGE_ORDER = ['round_of_16', 'quarter', 'semi', 'final'];

// groups: [[teamId (rank 1), teamId (rank 2), ...] per group] -> seed list ordered by rank, then group
export function seedOrder(groups) {
  const k = Math.max(...groups.map((g) => g.length));
  const out = [];
  for (let r = 0; r < k; r++) groups.forEach((g) => g[r] && out.push(g[r]));
  return out;
}
// Seed i plays seed N-1-i (1 vs N, 2 vs N-1...). With 2 groups this gives A1-B2 and B1-A2.
export function pairsFromSeeds(seeds) {
  const n = seeds.length;
  return Array.from({ length: n / 2 }, (_, i) => [seeds[i], seeds[n - 1 - i]]);
}
export function winnerOf(m) {
  if (m.home_score == null || m.away_score == null) return null;
  if (m.home_score !== m.away_score) return m.home_score > m.away_score ? m.home_team_id : m.away_team_id;
  return m.penalty_winner_id || null;
}
