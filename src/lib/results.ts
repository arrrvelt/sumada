// The organizer's results for one event, assembled from the rows it has.
//
// This module does the caller's half of ADR 0005 — the part the ADR assigns to
// the results screen rather than to the tabulation utilities:
//
//   - **Only complete sheets reach `rankContestants`.** A sheet counts only
//     when it has a row for every criterion; partial sheets are held out of the
//     average and reported as missing (ADR 0005 sub-question b). The filter
//     lives here, in the caller — `src/tabulation/weighted.ts` keeps averaging
//     whatever sheets it is handed, and its semantics are not touched.
//   - **Completeness is read from which `scores` rows exist, never from score
//     values.** ADR 0002 set the minimum score at 0, so a stored `0` is a real
//     score and can never mean "not scored". The counting is
//     `scoreCompleteness`, which never sees a score value at all.
//   - **Expected sheets come from claimed judges only** (`judges.user_id is not
//     null`). An invited judge who never redeemed their code is not missing.
//   - **A contestant with no complete sheet is "not scored yet", never last
//     place.** `rankContestants` drops a contestant with no sheets; this module
//     keeps them and labels them rather than letting them fall off the screen.
//
// It also carries the event's declared tie-break criterion to the ranking
// (ADR 0006): `rankContestants` has always taken an optional `tieBreakerId`,
// and this is where `events.tie_break_criterion_id` becomes it. Nothing is
// decided here either — which criterion settles a tie is the organizer's
// declaration, read by `src/lib/tie-break.ts`.
//
// Nothing here ranks and nothing here calculates a score. Placement, order and
// the `tied` flag all come from `rankContestants`; this module decides which
// sheets it sees, which criterion breaks its ties, and how its answer is laid
// out.

import {
  missingSheets,
  scoreCompleteness,
  type ContestantProgress,
  type ContestantRef,
  type JudgeRef,
  type ScoreCompleteness,
  type ScoreRowRef,
} from "@/lib/score-completeness";
import {
  declaredCriterionId,
  UNKNOWN_TIE_BREAK,
  type TieBreak,
} from "@/lib/tie-break";
import { rankContestants, type Criterion } from "@/tabulation/weighted";

// A stored score: the triple that says the row exists, plus the value the
// tabulation needs. Only the sheet building below reads `score`.
export type ScoreRow = ScoreRowRef & { score: number };

export type EventResultsInput = {
  judges: JudgeRef[];
  contestants: ContestantRef[];
  criteria: Criterion[];
  scores: ScoreRow[];
  // The event's declared tie-break criterion, as `src/lib/tie-break.ts` reads
  // `events.tie_break_criterion_id` (ADR 0006). Carried as that reading rather
  // than as the raw column so the three states stay apart here: an absent field
  // is an event that has not loaded, which is not the organizer having chosen
  // no tie-break.
  tieBreak?: TieBreak;
};

// Where a contestant placed, or that they have no complete sheet to place on.
//
// `tied` is read straight from `rankContestants` and means *another contestant
// holds this rank* — not *another contestant has the same total*. The two are
// different once a tie-break separates contestants whose totals match, so it is
// never re-derived by comparing scores here or on the screen.
export type Placing =
  | { kind: "ranked"; rank: number; score: number; tied: boolean }
  | { kind: "unscored" };

export type ResultRow = {
  id: string;
  name: string;
  placing: Placing;
  // Sheets claimed judges owe this contestant, split by whether they counted.
  // Row counts, never score values, and they are reported whether scoring is
  // open or closed (ADR 0005 option 4).
  countedSheets: number;
  missingSheets: number;
};

export type EventResults = {
  // Ranked contestants first, in the order `rankContestants` returned, then the
  // contestants with no complete sheet.
  rows: ResultRow[];
  completeness: ScoreCompleteness;
};

export function eventResults(input: EventResultsInput): EventResults {
  const { contestants, criteria } = input;

  // Row counting and sheet building are two different jobs on the same rows:
  // the count must never see a score value (ADR 0002), and the sheets exist to
  // carry them. Both apply the same rule for a complete sheet — a row for every
  // criterion — so the counted sheets below always agree with this count.
  const completeness = scoreCompleteness(input);
  const sheets = completeSheets(input);

  // Order within a shared rank follows input order: `rankContestants` sorts
  // stably, so the ranks it returns are order-independent but the sequence of
  // contestants sharing one is not, and a Supabase query guarantees no order of
  // its own. Sorting by name here — with the id settling two identical names —
  // is what makes the screen read the same way on every load.
  const byName = [...contestants].sort(byNameThenId);

  // The declared criterion is handed over as `rankContestants`' existing
  // `tieBreakerId`; where the event declared none, the call is the one it has
  // always made and the ranking is unchanged.
  const ranked = rankContestants(
    criteria,
    byName.map((contestant) => ({
      id: contestant.id,
      sheets: sheets.get(contestant.id) ?? [],
    })),
    declaredCriterionId(input.tieBreak ?? UNKNOWN_TIE_BREAK),
  );

  const named = new Map(
    contestants.map((contestant) => [contestant.id, contestant.name]),
  );
  const progress = new Map(
    completeness.contestants.map((contestant) => [contestant.id, contestant]),
  );
  const placed = new Set(ranked.map((result) => result.id));

  const rows: ResultRow[] = [];
  for (const result of ranked) {
    // `tieBreak` is deliberately not carried out of here. It is a raw criterion
    // average, not a weighted one, so it is not on the same scale as `score`
    // and must not be shown beside a total as though it were.
    rows.push(
      resultRow(result.id, named, progress, {
        kind: "ranked",
        rank: result.rank,
        score: result.score,
        tied: result.tied,
      }),
    );
  }
  for (const contestant of byName) {
    if (!placed.has(contestant.id)) {
      rows.push(resultRow(contestant.id, named, progress, { kind: "unscored" }));
    }
  }

  return { rows, completeness };
}

function resultRow(
  id: string,
  named: Map<string, string>,
  progress: Map<string, ContestantProgress>,
  placing: Placing,
): ResultRow {
  const tally = progress.get(id);
  return {
    id,
    name: named.get(id) ?? "",
    placing,
    countedSheets: tally?.complete ?? 0,
    missingSheets: tally ? missingSheets(tally) : 0,
  };
}

// The sheets that count, by contestant: one claimed judge's scores for one
// contestant, with a row for every criterion. A sheet short of one criterion is
// missing, not partially counted, so it is left out entirely (ADR 0005).
function completeSheets({
  judges,
  contestants,
  criteria,
  scores,
}: EventResultsInput): Map<string, Record<string, number>[]> {
  const claimedJudges = judges.filter((judge) => judge.user_id !== null);
  const judgeIds = new Set(claimedJudges.map((judge) => judge.id));
  const contestantIds = new Set(contestants.map((contestant) => contestant.id));
  const criterionIds = new Set(criteria.map((criterion) => criterion.id));

  // Keyed by criterion within each sheet, so a duplicated row cannot make a
  // partial sheet look complete. Rows pointing outside the event — an unclaimed
  // judge, a deleted criterion — are dropped rather than counted.
  const entered = new Map<string, Record<string, number>>();
  for (const row of scores) {
    if (
      !judgeIds.has(row.judge_id) ||
      !contestantIds.has(row.contestant_id) ||
      !criterionIds.has(row.criterion_id)
    ) {
      continue;
    }
    const key = sheetKey(row.judge_id, row.contestant_id);
    const sheet = entered.get(key) ?? {};
    sheet[row.criterion_id] = row.score;
    entered.set(key, sheet);
  }

  // Walked judge by judge rather than row by row, so the sheets a contestant is
  // averaged over arrive in the same order on every load.
  const complete = new Map<string, Record<string, number>[]>();
  for (const contestant of contestants) {
    const counted: Record<string, number>[] = [];
    for (const judge of claimedJudges) {
      const sheet = entered.get(sheetKey(judge.id, contestant.id));
      if (sheet && Object.keys(sheet).length === criteria.length) {
        counted.push(sheet);
      }
    }
    complete.set(contestant.id, counted);
  }
  return complete;
}

// Both halves are uuids, so a dash cannot be mistaken for the separator.
function sheetKey(judgeId: string, contestantId: string): string {
  return `${judgeId}/${contestantId}`;
}

function byNameThenId(a: ContestantRef, b: ContestantRef): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
