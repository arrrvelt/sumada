// How much of an event's scoring has been entered.
//
// Counted from which `scores` rows exist, never from score values (ADR 0005,
// docs/decisions/0005-results-completeness.md). ADR 0002 set the minimum score
// at 0, so a stored 0 is a real score and cannot mean "not scored" — nothing
// here reads a score value, which is why no score value is even an input.
//
// Two rules the ADR fixes, and this module keeps:
//
//   - "Every judge" means claimed judges only (`judges.user_id is not null`).
//     An invited judge who never redeemed their join code is not expected to
//     have scored anything, and is never reported as missing.
//   - A sheet counts only when it has a row for every criterion. A sheet
//     missing one criterion is missing, not partially counted.

export type CriterionRef = { id: string };
export type ContestantRef = { id: string; name: string };
export type JudgeRef = { id: string; name: string; user_id: string | null };

// A stored score, reduced to the triple that says it exists.
export type ScoreRowRef = {
  judge_id: string;
  contestant_id: string;
  criterion_id: string;
};

// One judge's sheet for one contestant is complete, partial or empty. Only
// "complete" counts; the other two are both missing.
export type SheetState = "complete" | "partial" | "empty";

export type SheetTally = {
  complete: number;
  partial: number;
  empty: number;
};

export type JudgeProgress = { id: string; name: string } & SheetTally;
export type ContestantProgress = { id: string; name: string } & SheetTally;

export type ScoreCompleteness = {
  criteriaCount: number;
  contestantCount: number;
  // Judges whose sheets are expected, and judges who never joined and so are
  // expected to have nothing.
  claimedJudgeCount: number;
  unclaimedJudgeCount: number;
  // Claimed judges × contestants, against how many of those sheets have a row
  // for every criterion.
  expectedSheets: number;
  completeSheets: number;
  // In the order they were passed in. Claimed judges only.
  judges: JudgeProgress[];
  contestants: ContestantProgress[];
  isComplete: boolean;
};

export type ScoreCompletenessInput = {
  judges: JudgeRef[];
  contestants: ContestantRef[];
  criteria: CriterionRef[];
  scores: ScoreRowRef[];
};

export function scoreCompleteness({
  judges,
  contestants,
  criteria,
  scores,
}: ScoreCompletenessInput): ScoreCompleteness {
  const claimedJudges = judges.filter((judge) => judge.user_id !== null);
  const criteriaCount = criteria.length;

  const entered = enteredCriteriaBySheet({
    claimedJudges,
    contestants,
    criteria,
    scores,
  });

  const sheetStateFor = (judgeId: string, contestantId: string): SheetState =>
    sheetState(entered.get(sheetKey(judgeId, contestantId))?.size ?? 0, criteriaCount);

  const judgeProgress = claimedJudges.map((judge) => ({
    id: judge.id,
    name: judge.name,
    ...tally(contestants.map((c) => sheetStateFor(judge.id, c.id))),
  }));

  const contestantProgress = contestants.map((contestant) => ({
    id: contestant.id,
    name: contestant.name,
    ...tally(claimedJudges.map((j) => sheetStateFor(j.id, contestant.id))),
  }));

  const expectedSheets = claimedJudges.length * contestants.length;
  let completeSheets = 0;
  for (const judge of judgeProgress) {
    completeSheets += judge.complete;
  }

  return {
    criteriaCount,
    contestantCount: contestants.length,
    claimedJudgeCount: claimedJudges.length,
    unclaimedJudgeCount: judges.length - claimedJudges.length,
    expectedSheets,
    completeSheets,
    judges: judgeProgress,
    contestants: contestantProgress,
    // An event with no judge, no contestant or no criterion has nothing
    // scored, which is not the same as being fully scored.
    isComplete: expectedSheets > 0 && completeSheets === expectedSheets,
  };
}

// Which criteria each sheet has a row for. A set, so a duplicated row cannot
// make a partial sheet look complete, and rows pointing outside the event —
// an unclaimed judge, a deleted criterion — are dropped rather than counted.
function enteredCriteriaBySheet({
  claimedJudges,
  contestants,
  criteria,
  scores,
}: {
  claimedJudges: JudgeRef[];
  contestants: ContestantRef[];
  criteria: CriterionRef[];
  scores: ScoreRowRef[];
}): Map<string, Set<string>> {
  const judgeIds = new Set(claimedJudges.map((judge) => judge.id));
  const contestantIds = new Set(contestants.map((c) => c.id));
  const criterionIds = new Set(criteria.map((c) => c.id));

  const entered = new Map<string, Set<string>>();
  for (const row of scores) {
    if (
      !judgeIds.has(row.judge_id) ||
      !contestantIds.has(row.contestant_id) ||
      !criterionIds.has(row.criterion_id)
    ) {
      continue;
    }
    const key = sheetKey(row.judge_id, row.contestant_id);
    const criteriaEntered = entered.get(key) ?? new Set<string>();
    criteriaEntered.add(row.criterion_id);
    entered.set(key, criteriaEntered);
  }
  return entered;
}

// Both halves are uuids, so a dash cannot be mistaken for the separator.
function sheetKey(judgeId: string, contestantId: string): string {
  return `${judgeId}/${contestantId}`;
}

function sheetState(enteredCount: number, criteriaCount: number): SheetState {
  if (enteredCount === 0) {
    return "empty";
  }
  return enteredCount === criteriaCount ? "complete" : "partial";
}

function tally(states: SheetState[]): SheetTally {
  const counted: SheetTally = { complete: 0, partial: 0, empty: 0 };
  for (const state of states) {
    counted[state] += 1;
  }
  return counted;
}

// The sheets an organizer would have to chase: anything not complete.
export function missingSheets(progress: SheetTally): number {
  return progress.partial + progress.empty;
}
