// How a result number is printed for the organizer.
//
// Two decimal places on every result number the organizer sees — the
// contestant's total, and equally any per-judge or per-criterion number shown
// beside it (ADR 0007 part A, option A3, with the owner's 2026-12-16 answer
// that the rule is the same everywhere a number appears).
//
// This is display only. Nothing stored or returned is rounded: the tabulation
// utilities keep full precision, and ranking compares at four decimal places
// inside `rankContestants` (ADR 0007 part B). Two contestants can therefore
// both print `96.60` and legitimately hold ranks 1 and 2, so a printed number
// never says whether two contestants are tied — the `tied` flag does.

export const RESULT_DECIMALS = 2;

export function formatResultNumber(value: number): string {
  // `toFixed` rounds the double it is handed, so a value sitting exactly on a
  // half can round towards whichever neighbour its binary form is nearer to.
  // That decides nothing: placement is settled at four decimal places before
  // anything here runs.
  return value.toFixed(RESULT_DECIMALS);
}
