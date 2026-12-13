import {
  missingSheets,
  scoreCompleteness,
  type ScoreRowRef,
} from "./score-completeness";

const criteria = [{ id: "talent" }, { id: "poise" }];
const contestants = [
  { id: "ana", name: "Ana" },
  { id: "ben", name: "Ben" },
];
const judges = [
  { id: "jo", name: "Jo", user_id: "user-jo" },
  { id: "kit", name: "Kit", user_id: "user-kit" },
];

// Every criterion scored, for one judge and one contestant.
function fullSheet(judgeId: string, contestantId: string): ScoreRowRef[] {
  return criteria.map((criterion) => ({
    judge_id: judgeId,
    contestant_id: contestantId,
    criterion_id: criterion.id,
  }));
}

function everySheet(): ScoreRowRef[] {
  return judges.flatMap((judge) =>
    contestants.flatMap((contestant) => fullSheet(judge.id, contestant.id)),
  );
}

test("a full grid of rows is complete", () => {
  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria,
    scores: everySheet(),
  });

  expect(completeness.expectedSheets).toBe(4);
  expect(completeness.completeSheets).toBe(4);
  expect(completeness.isComplete).toBe(true);
});

test("a contestant scored 0 across the board is fully scored", () => {
  // Scores of 0 are real scores (ADR 0002). Completeness is row presence, so
  // the value rides along here only to show that nothing reads it.
  const zeros: (ScoreRowRef & { score: number })[] = everySheet().map((row) => ({
    ...row,
    score: 0,
  }));

  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria,
    scores: zeros,
  });

  expect(completeness.isComplete).toBe(true);
  expect(completeness.contestants).toEqual([
    { id: "ana", name: "Ana", complete: 2, partial: 0, empty: 0 },
    { id: "ben", name: "Ben", complete: 2, partial: 0, empty: 0 },
  ]);
});

test("a sheet missing one criterion is missing, not complete", () => {
  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria,
    scores: [
      ...everySheet().filter(
        (row) => !(row.judge_id === "kit" && row.criterion_id === "poise"),
      ),
    ],
  });

  expect(completeness.completeSheets).toBe(2);
  expect(completeness.isComplete).toBe(false);
  expect(completeness.judges).toEqual([
    { id: "jo", name: "Jo", complete: 2, partial: 0, empty: 0 },
    { id: "kit", name: "Kit", complete: 0, partial: 2, empty: 0 },
  ]);
  expect(missingSheets(completeness.judges[1])).toBe(2);
});

test("an untouched sheet is empty rather than partial", () => {
  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria,
    scores: fullSheet("jo", "ana"),
  });

  expect(completeness.judges).toEqual([
    { id: "jo", name: "Jo", complete: 1, partial: 0, empty: 1 },
    { id: "kit", name: "Kit", complete: 0, partial: 0, empty: 2 },
  ]);
  expect(completeness.contestants).toEqual([
    { id: "ana", name: "Ana", complete: 1, partial: 0, empty: 1 },
    { id: "ben", name: "Ben", complete: 0, partial: 0, empty: 2 },
  ]);
});

test("an unclaimed judge is not expected to have scored anything", () => {
  const withInvited = [
    ...judges,
    { id: "lee", name: "Lee", user_id: null },
    { id: "mo", name: "Mo", user_id: null },
  ];

  const completeness = scoreCompleteness({
    judges: withInvited,
    contestants,
    criteria,
    scores: everySheet(),
  });

  expect(completeness.claimedJudgeCount).toBe(2);
  expect(completeness.unclaimedJudgeCount).toBe(2);
  expect(completeness.expectedSheets).toBe(4);
  expect(completeness.isComplete).toBe(true);
  expect(completeness.judges.map((judge) => judge.id)).toEqual(["jo", "kit"]);
  expect(
    completeness.contestants.every((contestant) => contestant.empty === 0),
  ).toBe(true);
});

test("rows from a judge who never claimed their code are not counted", () => {
  const completeness = scoreCompleteness({
    judges: [{ id: "lee", name: "Lee", user_id: null }],
    contestants,
    criteria,
    scores: fullSheet("lee", "ana"),
  });

  expect(completeness.expectedSheets).toBe(0);
  expect(completeness.completeSheets).toBe(0);
  expect(completeness.isComplete).toBe(false);
});

test("a duplicated row cannot complete a sheet", () => {
  const completeness = scoreCompleteness({
    judges: [judges[0]],
    contestants: [contestants[0]],
    criteria,
    scores: [
      { judge_id: "jo", contestant_id: "ana", criterion_id: "talent" },
      { judge_id: "jo", contestant_id: "ana", criterion_id: "talent" },
    ],
  });

  expect(completeness.completeSheets).toBe(0);
  expect(completeness.judges[0].partial).toBe(1);
});

test("a row for a criterion the event no longer has is ignored", () => {
  const completeness = scoreCompleteness({
    judges: [judges[0]],
    contestants: [contestants[0]],
    criteria,
    scores: [
      ...fullSheet("jo", "ana"),
      { judge_id: "jo", contestant_id: "ana", criterion_id: "removed" },
    ],
  });

  expect(completeness.completeSheets).toBe(1);
  expect(completeness.isComplete).toBe(true);
});

test("an event with no criteria is not complete", () => {
  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria: [],
    scores: [],
  });

  expect(completeness.criteriaCount).toBe(0);
  expect(completeness.expectedSheets).toBe(4);
  expect(completeness.completeSheets).toBe(0);
  expect(completeness.isComplete).toBe(false);
});

test("an event with nothing set up is not complete", () => {
  const completeness = scoreCompleteness({
    judges: [],
    contestants: [],
    criteria: [],
    scores: [],
  });

  expect(completeness.expectedSheets).toBe(0);
  expect(completeness.isComplete).toBe(false);
});

test("one judge's missing sheet leaves the other judge complete", () => {
  const completeness = scoreCompleteness({
    judges,
    contestants,
    criteria,
    scores: [
      ...fullSheet("jo", "ana"),
      ...fullSheet("jo", "ben"),
      ...fullSheet("kit", "ana"),
    ],
  });

  expect(completeness.completeSheets).toBe(3);
  expect(completeness.expectedSheets).toBe(4);
  expect(missingSheets(completeness.judges[0])).toBe(0);
  expect(missingSheets(completeness.judges[1])).toBe(1);
  expect(missingSheets(completeness.contestants[1])).toBe(1);
});
