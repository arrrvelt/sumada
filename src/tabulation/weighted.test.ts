import {
  Contestant,
  contestantScore,
  Criterion,
  judgeTotal,
  rankContestants,
} from "./weighted";

const criteria: Criterion[] = [
  { id: "talent", weight: 50, max: 10 },
  { id: "poise", weight: 30, max: 10 },
  { id: "qa", weight: 20, max: 5 },
];

// The criteria from ADR 0007's worked example: Q&A out of 3 makes a single sheet
// produce repeating values, which is where floating-point noise comes from.
const repeatingCriteria: Criterion[] = [
  { id: "talent", weight: 50, max: 10 },
  { id: "poise", weight: 30, max: 10 },
  { id: "qa", weight: 20, max: 3 },
];

// A criterion worth 3% out of 10 moves the total by 0.03 per 0.1 scored — the
// smallest real gap that comparing at four decimal places must not erase.
const fineCriteria: Criterion[] = [
  { id: "talent", weight: 50, max: 10 },
  { id: "poise", weight: 47, max: 10 },
  { id: "bonus", weight: 3, max: 10 },
];

// Audience worth 1% out of 100 moves one judge's total by 0.001 per 0.1 scored,
// so averaging the same 0.1 over a different number of judges lands a real gap on
// either side of the fourth decimal place the comparator stops at.
const boundaryCriteria: Criterion[] = [
  { id: "talent", weight: 60, max: 10 },
  { id: "poise", weight: 39, max: 10 },
  { id: "audience", weight: 1, max: 100 },
];

const localCriteria: Criterion[] = [
  { id: "production", weight: 30, max: 30 },
  { id: "talent", weight: 30, max: 30 },
  { id: "qa", weight: 30, max: 30 },
  { id: "audienceImpact", weight: 10, max: 10 },
];

test("weighted total for one judge", () => {
  expect(judgeTotal(criteria, { talent: 8, poise: 9, qa: 4 })).toBeCloseTo(
    83.0,
  );
});

test("when max equals weight, the total is a plain sum", () => {
  expect(
    judgeTotal(localCriteria, {
      production: 20,
      talent: 25,
      qa: 30,
      audienceImpact: 10,
    }),
  ).toBeCloseTo(85);
});

test("averages the total of all judges", () => {
  expect(
    contestantScore(criteria, [
      { talent: 8, poise: 9, qa: 4 },
      { talent: 7, poise: 8, qa: 5 },
    ]),
  ).toBeCloseTo(81.0);
});

test("returns null when no judge has scored yet", () => {
  expect(contestantScore(criteria, [])).toBeNull();
});

test("ranks contestants from highest to lowest, skipping unscored", () => {
  const result = rankContestants(criteria, [
    {
      id: "Ana",
      sheets: [
        { talent: 8, poise: 9, qa: 4 },
        { talent: 7, poise: 8, qa: 5 },
      ],
    },
    { id: "Ben", sheets: [{ talent: 10, poise: 10, qa: 5 }] },
    { id: "Cy", sheets: [] },
  ]);

  expect(result.map((r) => r.id)).toEqual(["Ben", "Ana"]);
});

test("rank contestants with ties", () => {
  const result = rankContestants(
    criteria,
    [
      {
        id: "Dee",
        sheets: [{ talent: 6, poise: 10, qa: 5 }],
      },
      {
        id: "Eve",
        sheets: [{ talent: 8, poise: 8, qa: 4 }],
      },
    ],
    "talent",
  );

  expect(result.map((r) => r.id)).toEqual(["Eve", "Dee"]);
});

// Ana and Ben both total 96.6, but the additions happen in an order that makes
// Ana's double 96.60000000000001. Comparing at four decimal places is what keeps
// that 1.42e-14 out of the placement (ADR 0007 part B).
const anaAndBen: Contestant[] = [
  { id: "Ana", sheets: [{ talent: 9.8, poise: 9.2, qa: 3.0 }] },
  { id: "Ben", sheets: [{ talent: 9.9, poise: 9.7, qa: 2.7 }] },
];

test("totals that are equal only in exact arithmetic reach the tie-break", () => {
  const result = rankContestants(repeatingCriteria, anaAndBen, "talent");

  expect(result.map((r) => [r.id, r.rank, r.tied])).toEqual([
    ["Ben", 1, false],
    ["Ana", 2, false],
  ]);
});

test("the same pair shares a rank when no tie-break is configured", () => {
  const result = rankContestants(repeatingCriteria, anaAndBen);

  expect(result.map((r) => [r.id, r.rank, r.tied])).toEqual([
    ["Ana", 1, true],
    ["Ben", 1, true],
  ]);
});

test("a tie-break that itself ties leaves the contestants sharing a rank", () => {
  const result = rankContestants(
    criteria,
    [
      { id: "Hal", sheets: [{ talent: 8, poise: 10, qa: 2 }] },
      { id: "Ivy", sheets: [{ talent: 8, poise: 8, qa: 3.5 }] },
    ],
    "talent",
  );

  expect(result.map((r) => [r.id, r.rank, r.tied])).toEqual([
    ["Hal", 1, true],
    ["Ivy", 1, true],
  ]);
});

test("shared ranks are numbered densely, so no place is skipped", () => {
  const result = rankContestants(criteria, [
    { id: "hundred", sheets: [{ talent: 10, poise: 10, qa: 5 }] },
    { id: "ninetyFiveA", sheets: [{ talent: 9, poise: 10, qa: 5 }] },
    { id: "ninetyFiveB", sheets: [{ talent: 10, poise: 9, qa: 4.5 }] },
    { id: "ninety", sheets: [{ talent: 10, poise: 10, qa: 2.5 }] },
  ]);

  expect(result.map((r) => r.rank)).toEqual([1, 2, 2, 3]);
  expect(result.map((r) => r.tied)).toEqual([false, true, true, false]);
});

test("three contestants on one rank are numbered densely too", () => {
  const result = rankContestants(criteria, [
    { id: "hundred", sheets: [{ talent: 10, poise: 10, qa: 5 }] },
    { id: "ninetyFiveA", sheets: [{ talent: 9, poise: 10, qa: 5 }] },
    { id: "ninetyFiveB", sheets: [{ talent: 10, poise: 9, qa: 4.5 }] },
    { id: "ninetyFiveC", sheets: [{ talent: 9.4, poise: 10, qa: 4.5 }] },
    { id: "ninety", sheets: [{ talent: 10, poise: 10, qa: 2.5 }] },
  ]);

  expect(result.map((r) => r.rank)).toEqual([1, 2, 2, 2, 3]);
});

test("a gap of 0.03 still separates two contestants", () => {
  const result = rankContestants(fineCriteria, [
    { id: "Kai", sheets: [{ talent: 9, poise: 9, bonus: 4.9 }] },
    { id: "Lia", sheets: [{ talent: 9, poise: 9, bonus: 5.0 }] },
  ]);

  expect(result.map((r) => [r.id, r.rank, r.tied])).toEqual([
    ["Lia", 1, false],
    ["Kai", 2, false],
  ]);
});

// A panel of identical sheets, except the first judge's audience score. One judge
// scoring 0.1 higher moves the contestant's average by 0.001 / judges.
const panel = (judges: number, firstAudience: number) =>
  Array.from({ length: judges }, (_, judge) => ({
    talent: 8,
    poise: 8,
    audience: judge === 0 ? firstAudience : 50,
  }));

test("a real gap smaller than the fourth decimal place shares a rank", () => {
  // 0.1 from one judge of 25 is a genuine 0.00004 gap: smaller than the
  // comparison precision, so it must not place one contestant above the other.
  const result = rankContestants(boundaryCriteria, [
    { id: "Mel", sheets: panel(25, 50) },
    { id: "Noe", sheets: panel(25, 50.1) },
  ]);

  const gap = Math.abs(result[0].score - result[1].score);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(0.0001);
  expect(result.map((r) => [r.rank, r.tied])).toEqual([
    [1, true],
    [1, true],
  ]);
});

test("a real gap larger than the fourth decimal place still separates", () => {
  // The same 0.1 over 5 judges is a 0.0002 gap, just the other side of the
  // comparison precision, and a real difference that small still has to place.
  const result = rankContestants(boundaryCriteria, [
    { id: "Mel", sheets: panel(5, 50) },
    { id: "Noe", sheets: panel(5, 50.1) },
  ]);

  const gap = Math.abs(result[0].score - result[1].score);
  expect(gap).toBeGreaterThan(0.0001);
  expect(gap).toBeLessThan(0.001);
  expect(result.map((r) => [r.id, r.rank, r.tied])).toEqual([
    ["Noe", 1, false],
    ["Mel", 2, false],
  ]);
});

test("an unbreakable tie ranks the same whichever order it arrives in", () => {
  const deeAndEve: Contestant[] = [
    { id: "Dee", sheets: [{ talent: 6, poise: 10, qa: 5 }] },
    { id: "Eve", sheets: [{ talent: 8, poise: 8, qa: 4 }] },
  ];
  const rankById = (contestants: Contestant[]) =>
    Object.fromEntries(
      rankContestants(criteria, contestants).map((r) => [r.id, r.rank]),
    );

  expect(rankById(deeAndEve)).toEqual({ Dee: 1, Eve: 1 });
  expect(rankById([...deeAndEve].reverse())).toEqual({ Dee: 1, Eve: 1 });
});

test("a resolved tie ranks the same whichever order it arrives in", () => {
  const rankById = (contestants: Contestant[]) =>
    Object.fromEntries(
      rankContestants(repeatingCriteria, contestants, "talent").map((r) => [
        r.id,
        r.rank,
      ]),
    );

  expect(rankById(anaAndBen)).toEqual({ Ben: 1, Ana: 2 });
  expect(rankById([...anaAndBen].reverse())).toEqual({ Ben: 1, Ana: 2 });
});

test("contestants with no sheets are still dropped before ranking", () => {
  const result = rankContestants(criteria, [
    { id: "Cy", sheets: [] },
    { id: "Ana", sheets: [{ talent: 9, poise: 10, qa: 5 }] },
    { id: "Ben", sheets: [{ talent: 10, poise: 9, qa: 4.5 }] },
  ]);

  expect(result.map((r) => [r.id, r.rank])).toEqual([
    ["Ana", 1],
    ["Ben", 1],
  ]);
});
