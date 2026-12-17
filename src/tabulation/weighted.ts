export type Criterion = { id: string; weight: number; max: number };
export type Contestant = { id: string; sheets: Record<string, number>[] }; //array of score sheets from judges
export type Ranked = {
  id: string;
  score: number;
  rank: number;
  tieBreak: number;
  tied: boolean; //true when another contestant holds the same rank
};

// ADR 0007 part B: ranking compares totals at four decimal places. Four is far
// below any difference a judging panel expresses and far above the 1e-14 noise
// floating-point addition introduces, so noise never decides a placement.
// It is a comparison precision only — nothing stored or returned is rounded.
//
// Exported, with `forComparison` below, so the gap the results screen states
// between two contestants whose totals print the same is rounded by the same
// function at the same precision that decided their order (ADR 0007, BELL-31).
// Restating the four in `src/lib/` would leave two copies to drift apart.
export const RANK_COMPARISON_DECIMALS = 4;

// Total score for one judge, based on the criteria and their weights
export function judgeTotal(
  criteria: Criterion[],
  scores: Record<string, number>, //one judge's scores, keyed by criterion id
): number {
  let total = 0;
  for (const c of criteria) {
    const score = scores[c.id] ?? 0;
    total += (score / c.max) * c.weight;
  }
  return total;
}

// Average score for a contestant across all judges, based on the criteria and their weights
export function contestantScore(
  criteria: Criterion[],
  sheets: Record<string, number>[], //array of score sheets from judges
): number | null {
  if (sheets.length === 0) {
    return null;
  }
  let total = 0;
  for (const sheet of sheets) {
    total += judgeTotal(criteria, sheet);
  }
  return total / sheets.length;
}

// Rank contestants based on their average scores, from highest to lowest, skipping unscored contestants.
// Totals are compared at four decimal places (ADR 0007 part B); where they are equal the event's
// tie-break criterion decides, and where that still ties the contestants share a rank (ADR 0006).
export function rankContestants(
  criteria: Criterion[],
  contestants: Contestant[],
  tieBreakerId?: string, //optional criterion id to break ties
): Ranked[] {
  const ranked: Ranked[] = [];

  for (const c of contestants) {
    const score = contestantScore(criteria, c.sheets);
    if (score !== null) {
      ranked.push({
        id: c.id,
        score: score,
        rank: 0,
        tieBreak: tieBreakerId ? criterionAverage(tieBreakerId, c.sheets) : 0,
        tied: false,
      });
    }
  }

  ranked.sort(
    (a, b) =>
      forComparison(b.score) - forComparison(a.score) ||
      forComparison(b.tieBreak) - forComparison(a.tieBreak),
  );

  return numberDensely(ranked);
}

// Assign ranks to an already sorted list. Contestants nothing separates share a rank, and the
// rank advances by one only when the next contestant is separated — dense numbering, 1, 2, 2, 3.
function numberDensely(sorted: Ranked[]): Ranked[] {
  const ranked = sorted.map((item) => ({ ...item }));
  let rank = 0;

  for (let i = 0; i < ranked.length; i++) {
    const previous = ranked[i - 1];
    const sharesRank =
      previous !== undefined && nothingSeparates(previous, ranked[i]);

    if (!sharesRank) {
      rank++;
    } else {
      previous.tied = true;
      ranked[i].tied = true;
    }
    ranked[i].rank = rank;
  }

  return ranked;
}

// Two contestants are tied when their totals are equal at the comparison precision and the
// tie-break criterion does not separate them either — the case ADR 0006 gives a shared rank.
function nothingSeparates(a: Ranked, b: Ranked): boolean {
  return (
    forComparison(a.score) === forComparison(b.score) &&
    forComparison(a.tieBreak) === forComparison(b.tieBreak)
  );
}

// A score as the comparator sees it. Exported for the results screen's gap,
// which must subtract the totals as this comparator saw them; its body, its
// callers here and what it returns are unchanged.
export function forComparison(score: number): number {
  return Number(score.toFixed(RANK_COMPARISON_DECIMALS));
}

function criterionAverage(
  criterionId: string,
  sheets: Record<string, number>[],
): number {
  let total = 0;
  for (const sheet of sheets) {
    total += sheet[criterionId] ?? 0;
  }
  return total / sheets.length;
}
