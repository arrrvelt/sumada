// Whether an event is still taking scores.
//
// Closing scoring is a property of the event, not of a judge (ADR 0003,
// docs/specs/organizer-closed-scoring.md): `events.scoring_closed_at` is null
// while judging is open and holds the close time once the organizer ends it.
//
// "unknown" is its own answer because a screen renders before the event has
// loaded, and a screen that does not yet know must not offer input the
// database would refuse.

export type ScoringWindow =
  | { kind: "unknown" }
  | { kind: "open" }
  | { kind: "closed"; closedAt: string };

export const UNKNOWN_SCORING_WINDOW: ScoringWindow = { kind: "unknown" };

export function scoringWindowOf(
  scoringClosedAt: string | null | undefined,
): ScoringWindow {
  if (scoringClosedAt === undefined) {
    return { kind: "unknown" };
  }
  if (scoringClosedAt === null) {
    return { kind: "open" };
  }
  return { kind: "closed", closedAt: scoringClosedAt };
}

// Only an event known to be open may be written to. Anything else — closed, or
// not loaded yet — means read-only, so a rejected write is never offered as if
// it would save.
export function canWriteScores(window: ScoringWindow): boolean {
  return window.kind === "open";
}

// When scoring closed, as the organizer reads it. A timestamp the device cannot
// parse is shown as it was stored rather than as "Invalid Date".
export function closedAtLabel(closedAt: string): string {
  const closed = new Date(closedAt);
  return Number.isNaN(closed.getTime()) ? closedAt : closed.toLocaleString();
}
