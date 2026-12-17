import { formatGap, separationOf, type Separation } from "./result-gap";
import { formatResultNumber } from "./result-number";
import { eventResults, type Placing, type ScoreRow } from "./results";
import { tieBreakOf } from "./tie-break";
import { rankContestants } from "@/tabulation/weighted";

function ranked(rank: number, score: number, tied = false): Placing {
  return { kind: "ranked", rank, score, tied };
}

function sheetRows(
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

const unscored: Placing = { kind: "unscored" };

// ADR 0007's own table: Talent 50 out of 10, Poise 30 out of 10, Q&A 20 out of
// 3. The criteria that produce the float case below from one sheet each.
const criteria = [
  { id: "talent", weight: 50, max: 10 },
  { id: "poise", weight: 30, max: 10 },
  { id: "qa", weight: 20, max: 3 },
];

test("a real gap behind two identical printed totals is stated", () => {
  // Both print 96.60 and they hold ranks 1 and 2, which is the accepted cost of
  // A3 + B3 and the whole reason this exists.
  expect(formatResultNumber(96.6022)).toBe(formatResultNumber(96.6));

  const separation = separationOf(ranked(1, 96.6022), ranked(2, 96.6));

  expect(separation).toEqual({ kind: "gap", gap: 0.0022 });
  expect(separation.kind === "gap" && formatGap(separation.gap)).toBe("0.0022");
});

test("mathematically equal totals that differ in floating point are not a gap", () => {
  // The Ana/Ben case from ADR 0007. Ana's total is computed as
  // 96.60000000000001 and Ben's as 96.6 — the same score, added in a different
  // order. Part B exists so that 1.42e-14 never places anyone, and the gap must
  // not present it as a separation either.
  const results = rankContestants(criteria, [
    { id: "ana", sheets: [{ talent: 9.8, poise: 9.2, qa: 3.0 }] },
    { id: "ben", sheets: [{ talent: 9.9, poise: 9.7, qa: 2.7 }] },
  ]);

  // The premise: two different doubles, and the comparator shares the rank
  // anyway. So the screen reads "tied", from the flag and not from the numbers.
  expect(results[0].score).not.toBe(results[1].score);
  expect(results.map((result) => result.rank)).toEqual([1, 1]);
  expect(results.every((result) => result.tied)).toBe(true);

  const placings = results.map((result) =>
    ranked(result.rank, result.score, result.tied),
  );

  expect(separationOf(placings[0], placings[1])).toEqual({ kind: "none" });
});

test("float noise handed two different ranks is never printed as a gap", () => {
  // Belt and braces on the same case: were a pair this close ever to hold
  // different ranks, the gap would round to zero, and `0.0000` beside two ranks
  // is the unexplained order this change exists to remove. It reads as the
  // tie-break instead.
  const separation = separationOf(
    ranked(1, 96.60000000000001),
    ranked(2, 96.6),
  );

  expect(separation).toEqual({ kind: "tieBreak" });
});

test("a pair the tie-break criterion separated is reached from a real ranking", () => {
  // The case ADR 0007 recorded for when a caller passes `tieBreakerId`, now
  // that one does (BELL-37). Both contestants total exactly 90 by different
  // routes, so the total cannot separate them at four decimal places; talent
  // can, and the organizer declared it. They hold two ranks on a gap of zero,
  // which is the one thing that must not print as `0.0000`.
  const results = eventResults({
    judges: [{ id: "jo", name: "Jo", user_id: "user-jo" }],
    contestants: [
      { id: "ana", name: "Ana" },
      { id: "ben", name: "Ben" },
    ],
    criteria: [
      { id: "talent", weight: 50, max: 10 },
      { id: "poise", weight: 30, max: 10 },
      { id: "qa", weight: 20, max: 5 },
    ],
    scores: [
      ...sheetRows("jo", "ana", { talent: 8, poise: 10, qa: 5 }),
      ...sheetRows("jo", "ben", { talent: 10, poise: 10, qa: 2.5 }),
    ],
    tieBreak: tieBreakOf("talent"),
  });

  const [first, second] = results.rows;
  expect(first.placing).toMatchObject({ rank: 1, tied: false });
  expect(second.placing).toMatchObject({ rank: 2, tied: false });

  expect(separationOf(first.placing, second.placing)).toEqual({
    kind: "tieBreak",
  });
});

test("a pair the printed totals already separate says nothing", () => {
  // `ahead by 2.4000` beside 96.60 and 94.20 competes with the numbers that
  // matter, so the screen stays quiet.
  expect(separationOf(ranked(1, 96.6), ranked(2, 94.2))).toEqual({
    kind: "none",
  });
  // Two places apart is enough to be quiet, however small the gap looks.
  expect(separationOf(ranked(1, 96.6), ranked(2, 96.59))).toEqual({
    kind: "none",
  });
});

test("a genuine shared rank is left to the tied flag", () => {
  expect(separationOf(ranked(1, 96.6, true), ranked(1, 96.6, true))).toEqual({
    kind: "none",
  });
});

test("an unscored contestant has no gap against or from them", () => {
  // A contestant with no complete sheet is "not scored yet" and is never last
  // place (ADR 0005), so nothing is measured against them in either direction.
  expect(separationOf(ranked(1, 96.6), unscored)).toEqual({ kind: "none" });
  expect(separationOf(unscored, ranked(1, 96.6))).toEqual({ kind: "none" });
  expect(separationOf(unscored, unscored)).toEqual({ kind: "none" });
});

test("the contestant at the top has nobody above them", () => {
  expect(separationOf(undefined, ranked(1, 96.6))).toEqual({ kind: "none" });
});

test("three contestants printing the same total each carry their own gap", () => {
  const first = ranked(1, 96.6035);
  const second = ranked(2, 96.6022);
  const third = ranked(3, 96.6);

  expect(separationOf(first, second)).toEqual({ kind: "gap", gap: 0.0013 });
  expect(separationOf(second, third)).toEqual({ kind: "gap", gap: 0.0022 });
});

test("a gap prints at four decimal places, the precision the order was decided at", () => {
  expect(formatGap(0.0022)).toBe("0.0022");
  // The smallest gap the accepted reading can produce: the totals are rounded
  // to four places before they are subtracted, so nothing finer exists.
  expect(formatGap(0.0001)).toBe("0.0001");
  expect(formatGap(2.4)).toBe("2.4000");
});

test("the gap is the difference the comparator saw, not of the raw doubles", () => {
  // The case the rejected reading got wrong, and the reason this one was
  // recommended. These two sit either side of a four-place rounding boundary:
  // subtracting the raw totals gives about 1e-10, which prints as `0.0000`
  // beside two different ranks. The comparator saw 96.6003 and 96.6002, and
  // that 0.0001 is what placed them, so that is what the gap reports.
  expect(96.60025 - 96.6002499999).toBeLessThan(0.0001);

  const separation: Separation = separationOf(
    ranked(1, 96.60025),
    ranked(2, 96.6002499999),
  );

  expect(separation).toEqual({ kind: "gap", gap: 0.0001 });
});
