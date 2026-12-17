import { formatResultNumber } from "./result-number";
import {
  eventResults,
  type EventResults,
  type ResultRow,
  type ScoreRow,
} from "./results";
import { tieBreakOf } from "./tie-break";

// ADR 0005's worked example: one complete sheet of 10, 10, 5 gives 100.
const criteria = [
  { id: "talent", weight: 50, max: 10 },
  { id: "poise", weight: 30, max: 10 },
  { id: "qa", weight: 20, max: 5 },
];
const contestants = [
  { id: "ana", name: "Ana" },
  { id: "ben", name: "Ben" },
];
const judges = [
  { id: "jo", name: "Jo", user_id: "user-jo" },
  { id: "kit", name: "Kit", user_id: "user-kit" },
];

function sheet(
  judgeId: string,
  contestantId: string,
  scores: Record<string, number>,
): ScoreRow[] {
  return Object.entries(scores).map(([criterionId, score]) => ({
    judge_id: judgeId,
    contestant_id: contestantId,
    criterion_id: criterionId,
    score,
  }));
}

function rowFor(results: EventResults, id: string): ResultRow {
  const row = results.rows.find((candidate) => candidate.id === id);
  if (!row) {
    throw new Error(`No result row for ${id}`);
  }
  return row;
}

function names(results: EventResults): string[] {
  return results.rows.map((row) => row.name);
}

test("contestants are ranked by weighted total, highest first", () => {
  const results = eventResults({
    judges,
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("kit", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("jo", "ben", { talent: 8, poise: 8, qa: 4 }),
      ...sheet("kit", "ben", { talent: 8, poise: 8, qa: 4 }),
    ],
  });

  expect(names(results)).toEqual(["Ana", "Ben"]);
  expect(rowFor(results, "ana").placing).toEqual({
    kind: "ranked",
    rank: 1,
    score: 100,
    tied: false,
  });
  const ben = rowFor(results, "ben").placing;
  expect(ben.kind).toBe("ranked");
  expect(ben.kind === "ranked" && ben.rank).toBe(2);
  expect(ben.kind === "ranked" && ben.score).toBeCloseTo(80, 10);
});

test("a partial sheet is held out of the average and reported as missing", () => {
  // ADR 0005's dilution case: averaged in as-is, Kit's talent-only sheet would
  // drag Ana from 100 to 75. Held out, Ana keeps the complete sheet's 100 and
  // the sheet is reported missing instead.
  const results = eventResults({
    judges,
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("kit", "ana", { talent: 10 }),
    ],
  });

  const ana = rowFor(results, "ana");
  expect(ana.placing).toEqual({
    kind: "ranked",
    rank: 1,
    score: 100,
    tied: false,
  });
  expect(ana.countedSheets).toBe(1);
  expect(ana.missingSheets).toBe(1);
});

test("a contestant with no complete sheet is not scored, not last", () => {
  const results = eventResults({
    judges,
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 6, poise: 6, qa: 3 }),
      ...sheet("kit", "ana", { talent: 6, poise: 6, qa: 3 }),
      // Both of Ben's sheets stop short of the last criterion.
      ...sheet("jo", "ben", { talent: 10, poise: 10 }),
      ...sheet("kit", "ben", { talent: 10, poise: 10 }),
    ],
  });

  const ben = rowFor(results, "ben");
  expect(ben.placing).toEqual({ kind: "unscored" });
  expect(ben.countedSheets).toBe(0);
  expect(ben.missingSheets).toBe(2);
  // And Ana still places, rather than being ranked against a contestant who
  // has no total at all.
  expect(rowFor(results, "ana").placing).toMatchObject({ rank: 1 });
});

test("a contestant scored 0 everywhere is ranked last, never unscored", () => {
  // A stored 0 is a real score (ADR 0002). Completeness is row presence, so a
  // sheet of zeros is a complete sheet.
  const results = eventResults({
    judges,
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("kit", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("jo", "ben", { talent: 0, poise: 0, qa: 0 }),
      ...sheet("kit", "ben", { talent: 0, poise: 0, qa: 0 }),
    ],
  });

  expect(rowFor(results, "ben").placing).toEqual({
    kind: "ranked",
    rank: 2,
    score: 0,
    tied: false,
  });
  expect(rowFor(results, "ben").countedSheets).toBe(2);
});

test("an unclaimed judge's rows are neither averaged in nor expected", () => {
  // Zed was invited and never redeemed the code, so nothing is expected from
  // Zed — and the rows carrying Zed's judge id are not part of any average.
  const results = eventResults({
    judges: [...judges, { id: "zed", name: "Zed", user_id: null }],
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("kit", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("zed", "ana", { talent: 0, poise: 0, qa: 0 }),
    ],
  });

  const ana = rowFor(results, "ana");
  expect(ana.placing).toMatchObject({ score: 100 });
  expect(ana.countedSheets).toBe(2);
  expect(ana.missingSheets).toBe(0);
  expect(results.completeness.unclaimedJudgeCount).toBe(1);
  expect(results.completeness.expectedSheets).toBe(4);
});

test("a duplicated row cannot make a partial sheet complete", () => {
  const results = eventResults({
    judges: [judges[0]],
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 9 }),
      // The same criterion again, however it got there.
      {
        judge_id: "jo",
        contestant_id: "ana",
        criterion_id: "talent",
        score: 9,
      },
      ...sheet("jo", "ana", { poise: 9 }),
    ],
  });

  expect(rowFor(results, "ana").placing).toEqual({ kind: "unscored" });
});

test("contestants nothing separates share a rank, numbered densely", () => {
  // The ADR 0007 pair: mathematically equal totals that differ in floating
  // point. Equal at four decimal places, so they share rank 1, and the next
  // contestant takes 2 rather than 3.
  const adrCriteria = [
    { id: "talent", weight: 50, max: 10 },
    { id: "poise", weight: 30, max: 10 },
    { id: "qa", weight: 20, max: 3 },
  ];
  const results = eventResults({
    judges: [judges[0]],
    contestants: [...contestants, { id: "cas", name: "Cas" }],
    criteria: adrCriteria,
    scores: [
      ...sheet("jo", "ana", { talent: 9.8, poise: 9.2, qa: 3 }),
      ...sheet("jo", "ben", { talent: 9.9, poise: 9.7, qa: 2.7 }),
      ...sheet("jo", "cas", { talent: 8, poise: 8, qa: 2 }),
    ],
  });

  expect(rowFor(results, "ana").placing).toMatchObject({ rank: 1, tied: true });
  expect(rowFor(results, "ben").placing).toMatchObject({ rank: 1, tied: true });
  expect(rowFor(results, "cas").placing).toMatchObject({ rank: 2, tied: false });
});

test("two contestants a rank apart can print the same total, untied", () => {
  // A3 + B3's accepted cost, which is why `tied` is read from the flag and
  // never inferred from the printed numbers: the gap here is 0.002, real at
  // four decimal places and invisible at two.
  const fineCriteria = [
    { id: "performance", weight: 90, max: 10 },
    { id: "costume", weight: 10, max: 100 },
  ];
  const panel = [1, 2, 3, 4, 5].map((n) => ({
    id: `judge-${n}`,
    name: `Judge ${n}`,
    user_id: `user-${n}`,
  }));
  const scores = panel.flatMap((judge, index) => [
    ...sheet(judge.id, "ana", { performance: 9, costume: 80 }),
    ...sheet(judge.id, "ben", {
      performance: 9,
      costume: index === 0 ? 80.1 : 80,
    }),
  ]);

  const results = eventResults({
    judges: panel,
    contestants,
    criteria: fineCriteria,
    scores,
  });

  const ana = rowFor(results, "ana").placing;
  const ben = rowFor(results, "ben").placing;
  expect(ben).toMatchObject({ rank: 1, tied: false });
  expect(ana).toMatchObject({ rank: 2, tied: false });
  expect(ana.kind === "ranked" && ben.kind === "ranked").toBe(true);
  if (ana.kind === "ranked" && ben.kind === "ranked") {
    expect(formatResultNumber(ana.score)).toBe(formatResultNumber(ben.score));
  }
});

test("contestants sharing a rank are ordered by name, whatever order they arrive in", () => {
  const sameSheets = (contestantId: string) =>
    sheet("jo", contestantId, { talent: 9, poise: 9, qa: 4 });
  const tied = [
    { id: "c3", name: "Cas" },
    { id: "c1", name: "Ana" },
    { id: "c2", name: "Ben" },
  ];
  const scores = tied.flatMap((contestant) => sameSheets(contestant.id));

  const asGiven = eventResults({
    judges: [judges[0]],
    contestants: tied,
    criteria,
    scores,
  });
  const reversed = eventResults({
    judges: [judges[0]],
    contestants: [...tied].reverse(),
    criteria,
    scores,
  });

  expect(names(asGiven)).toEqual(["Ana", "Ben", "Cas"]);
  expect(names(reversed)).toEqual(["Ana", "Ben", "Cas"]);
  for (const results of [asGiven, reversed]) {
    for (const row of results.rows) {
      expect(row.placing).toMatchObject({ rank: 1, tied: true });
    }
  }
});

// Two sheets that both total 90 by different routes: 8/10/5 and 10/10/2.5.
// They differ on talent and agree on poise, so one of the event's criteria
// separates them as a tie-break and another does not.
const equalTotals = [
  ...sheet("jo", "ana", { talent: 8, poise: 10, qa: 5 }),
  ...sheet("jo", "ben", { talent: 10, poise: 10, qa: 2.5 }),
];

test("the declared tie-break criterion separates equal totals", () => {
  const results = eventResults({
    judges: [judges[0]],
    contestants,
    criteria,
    scores: equalTotals,
    tieBreak: tieBreakOf("talent"),
  });

  // Ben's 10 on talent against Ana's 8 puts Ben first — ahead of Ana, who
  // sorts before him by name, so this is the tie-break deciding it and not the
  // order the contestants arrived in.
  expect(names(results)).toEqual(["Ben", "Ana"]);
  expect(rowFor(results, "ben").placing).toMatchObject({
    rank: 1,
    tied: false,
  });
  expect(rowFor(results, "ana").placing).toMatchObject({
    rank: 2,
    tied: false,
  });
});

test("a declared criterion that does not separate them leaves them tied", () => {
  // Poise is 10 for both, so ADR 0006's fallback applies: a shared rank, each
  // marked tied.
  const results = eventResults({
    judges: [judges[0]],
    contestants,
    criteria,
    scores: equalTotals,
    tieBreak: tieBreakOf("poise"),
  });

  expect(rowFor(results, "ana").placing).toMatchObject({ rank: 1, tied: true });
  expect(rowFor(results, "ben").placing).toMatchObject({ rank: 1, tied: true });
});

test("equal totals with nothing declared rank as they always have", () => {
  // The ordinary case: a null column, and an event that has not loaded reaching
  // the same ranking rather than being read as "the organizer chose none".
  for (const tieBreak of [tieBreakOf(null), undefined]) {
    const results = eventResults({
      judges: [judges[0]],
      contestants,
      criteria,
      scores: equalTotals,
      tieBreak,
    });

    expect(rowFor(results, "ana").placing).toMatchObject({
      rank: 1,
      tied: true,
    });
    expect(rowFor(results, "ben").placing).toMatchObject({
      rank: 1,
      tied: true,
    });
  }
});

test("a declared criterion no sheet carries separates nobody", () => {
  // The declaration survives the criterion being deleted from the event, so the
  // id can point at nothing the sheets have. Every contestant then averages 0
  // on it, which separates no one, and the shared rank stands.
  const results = eventResults({
    judges: [judges[0]],
    contestants,
    criteria,
    scores: equalTotals,
    tieBreak: tieBreakOf("deleted-criterion"),
  });

  expect(rowFor(results, "ana").placing).toMatchObject({ rank: 1, tied: true });
  expect(rowFor(results, "ben").placing).toMatchObject({ rank: 1, tied: true });
});

test("unscored contestants come after the ranked ones, in name order", () => {
  const results = eventResults({
    judges: [judges[0]],
    contestants: [
      { id: "zoe", name: "Zoe" },
      { id: "ana", name: "Ana" },
      { id: "ben", name: "Ben" },
    ],
    criteria,
    scores: sheet("jo", "zoe", { talent: 7, poise: 7, qa: 3 }),
  });

  expect(names(results)).toEqual(["Zoe", "Ana", "Ben"]);
  expect(rowFor(results, "ana").placing).toEqual({ kind: "unscored" });
  expect(rowFor(results, "ben").placing).toEqual({ kind: "unscored" });
});

test("an event with no criteria has nothing to score", () => {
  const results = eventResults({
    judges,
    contestants,
    criteria: [],
    scores: [],
  });

  expect(results.completeness.criteriaCount).toBe(0);
  expect(results.rows.map((row) => row.placing)).toEqual([
    { kind: "unscored" },
    { kind: "unscored" },
  ]);
});

test("counted sheets agree with the completeness count", () => {
  const results = eventResults({
    judges,
    contestants,
    criteria,
    scores: [
      ...sheet("jo", "ana", { talent: 10, poise: 10, qa: 5 }),
      ...sheet("kit", "ana", { talent: 9 }),
      ...sheet("jo", "ben", { talent: 8, poise: 8, qa: 4 }),
    ],
  });

  let counted = 0;
  for (const row of results.rows) {
    counted += row.countedSheets;
  }
  expect(counted).toBe(results.completeness.completeSheets);
  expect(results.completeness.isComplete).toBe(false);
});
