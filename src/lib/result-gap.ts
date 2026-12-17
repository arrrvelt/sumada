// Why one contestant placed above another whose total prints the same number.
//
// A3 + B3 ranks at four decimal places and prints two (ADR 0007), so two
// contestants can both print `96.60` and hold ranks 1 and 2 on a real gap of
// `0.0022`. That is the accepted cost of the choice, and this module is how the
// organizer sees the reason for such an order: the screen states **the gap**
// between the two, and neither total gains a digit. A difference between two
// totals is not a result number, so it carries its own precision where a score
// may not — that is what keeps two decimal places the one rule everywhere a
// result number appears (ADR 0007 part A).
//
// The two readings that choice implied were accepted on 2026-12-17. They are
// implemented here, not decided here:
//
//   - **What is subtracted: the totals as the comparator saw them** — each
//     rounded to four places, then subtracted. The gap shown is then exactly
//     the gap that placed them, its smallest non-zero value is `0.0001`, and it
//     can never print `0.0000` beside two different ranks. The rounding is
//     `forComparison` itself, imported from the comparator rather than
//     restated: a second copy of the four could drift from the one that decides
//     the order, and a printed gap left behind by a change to the comparison
//     precision is the defect BELL-32's tests exist to catch.
//   - **When it is shown: only where the two totals print identically** at two
//     decimal places. The condition keys on the printed numbers being equal,
//     not on the raw gap being small, so it fires exactly where the screen
//     looks arbitrary and stays quiet where the numbers already explain the
//     order. Where three or more contestants print the same total, each
//     adjacent pair carries its own gap.
//
// Nothing here ranks and nothing here is stored. Four decimal places stays a
// comparison precision: the gap is derived for display from the full-precision
// `score` that `eventResults` already returns, and rounded only to be shown.
//
// A shared rank is not this module's business. Contestants who genuinely share
// one read as *tied*, from the `tied` flag `rankContestants` returns (ADR
// 0006) — never from a gap of zero and never from two totals that print the
// same. An apparently-equal order and a real tie are different things, so this
// module reports nothing at all for a shared rank.

import { formatResultNumber } from "@/lib/result-number";
import { type Placing } from "@/lib/results";
import { RANK_COMPARISON_DECIMALS, forComparison } from "@/tabulation/weighted";

// What separated two contestants whose totals print the same number.
//
// "none" is the ordinary answer: the printed totals differ, one of the two has
// no total to place on, or they share a rank. It means there is nothing to
// explain, not that the two are equal.
export type Separation =
  | { kind: "none" }
  | { kind: "gap"; gap: number }
  | { kind: "tieBreak" };

const NOTHING_TO_EXPLAIN: Separation = { kind: "none" };

// What separated a contestant from the one placed immediately above them, where
// the printed totals do not say. `ahead` is the placing of the row above on the
// screen, absent for the first row.
export function separationOf(
  ahead: Placing | undefined,
  behind: Placing,
): Separation {
  if (ahead === undefined || ahead.kind !== "ranked") {
    return NOTHING_TO_EXPLAIN;
  }
  if (behind.kind !== "ranked") {
    return NOTHING_TO_EXPLAIN;
  }
  // Contestants sharing a rank are told apart by `tied`, so there is no gap to
  // state between them even though their totals print the same.
  if (ahead.rank === behind.rank) {
    return NOTHING_TO_EXPLAIN;
  }
  // Where the printed numbers already explain the order, a four-place gap
  // beside them explains nothing and competes with the numbers that matter.
  if (formatResultNumber(ahead.score) !== formatResultNumber(behind.score)) {
    return NOTHING_TO_EXPLAIN;
  }

  // Rounded by the comparator's own function at the comparator's own precision,
  // so this is the difference that placed them rather than a difference of raw
  // doubles. Rounding the subtraction too keeps the float dust of
  // `96.6022 - 96.6` out of the number, and makes "equal at four places" an
  // exact test rather than one against an epsilon.
  const gap = forComparison(
    forComparison(ahead.score) - forComparison(behind.score),
  );
  if (gap === 0) {
    // Equal at four places and still a rank apart: the total is not what
    // separated them, so the tie-break criterion did (ADR 0006), and a gap is
    // the wrong thing to print. This arises on a real event since BELL-37:
    // `eventResults` passes the organizer's declared criterion to
    // `rankContestants`, so the ranking can separate a pair the total cannot.
    return { kind: "tieBreak" };
  }
  return { kind: "gap", gap };
}

// How a gap is printed: four decimal places, the precision the order was
// decided at, so the number the organizer reads is the number that placed them.
// Deliberately not `formatResultNumber` — at two places `0.0022` would print
// `0.00` and explain nothing, and a gap is not a result number (ADR 0007).
export function formatGap(gap: number): string {
  return gap.toFixed(RANK_COMPARISON_DECIMALS);
}
