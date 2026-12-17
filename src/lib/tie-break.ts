// The event's declared tie-break criterion.
//
// The organizer declares one of their event's criteria before the event, and
// where that criterion still does not separate two contestants they share a
// rank shown as tied (ADR 0006, option 3a with option 2 as the fallback).
// `events.tie_break_criterion_id` is null while nothing is declared, which is
// the ordinary case rather than a missing value.
//
// "unknown" is its own answer for the same reason it is in scoring-window.ts: a
// screen renders before the event has loaded, and "not loaded yet" must not be
// shown as "the organizer chose no tie-break".

export type TieBreak =
  | { kind: "unknown" }
  | { kind: "unset" }
  | { kind: "declared"; criterionId: string };

export const UNKNOWN_TIE_BREAK: TieBreak = { kind: "unknown" };

export function tieBreakOf(
  tieBreakCriterionId: string | null | undefined,
): TieBreak {
  if (tieBreakCriterionId === undefined) {
    return { kind: "unknown" };
  }
  if (tieBreakCriterionId === null) {
    return { kind: "unset" };
  }
  return { kind: "declared", criterionId: tieBreakCriterionId };
}

// Whether this criterion is the declared one. Nothing is the declared criterion
// until the event has loaded, so an unknown tie-break marks no option as chosen
// rather than appearing to have chosen "none".
export function isDeclaredCriterion(
  tieBreak: TieBreak,
  criterionId: string,
): boolean {
  return tieBreak.kind === "declared" && tieBreak.criterionId === criterionId;
}

// Whether the organizer has looked at this and chosen no tie-break criterion,
// as opposed to the event not having loaded yet.
export function isNoTieBreakDeclared(tieBreak: TieBreak): boolean {
  return tieBreak.kind === "unset";
}

// The criterion a ranking breaks ties on, as `rankContestants` takes it: a
// criterion id, or undefined where there is none to give it. Only a declared
// criterion is one. An event that has not loaded is still "unknown" here rather
// than "the organizer chose no tie-break" — the two stay different readings of
// the column, and neither has a criterion to rank on, so both leave the
// ranking's optional tie-breaker unset.
export function declaredCriterionId(tieBreak: TieBreak): string | undefined {
  return tieBreak.kind === "declared" ? tieBreak.criterionId : undefined;
}
