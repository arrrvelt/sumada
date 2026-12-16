import {
  canWriteScores,
  closedAtLabel,
  scoringWindowOf,
  UNKNOWN_SCORING_WINDOW,
} from "./scoring-window";

describe("scoringWindowOf", () => {
  it("reads a null close time as open", () => {
    expect(scoringWindowOf(null)).toEqual({ kind: "open" });
  });

  it("reads a close time as closed, and keeps it", () => {
    expect(scoringWindowOf("2026-12-06T15:25:14Z")).toEqual({
      kind: "closed",
      closedAt: "2026-12-06T15:25:14Z",
    });
  });

  it("reads a missing field as unknown rather than as open", () => {
    expect(scoringWindowOf(undefined)).toEqual({ kind: "unknown" });
  });
});

describe("canWriteScores", () => {
  it("allows writes only while scoring is open", () => {
    expect(canWriteScores(scoringWindowOf(null))).toBe(true);
  });

  it("refuses writes once scoring has closed", () => {
    expect(canWriteScores(scoringWindowOf("2026-12-06T15:25:14Z"))).toBe(false);
  });

  it("refuses writes while the close state is still unknown", () => {
    expect(canWriteScores(UNKNOWN_SCORING_WINDOW)).toBe(false);
  });
});

describe("closedAtLabel", () => {
  it("shows the close time in the device's own format", () => {
    expect(closedAtLabel("2026-12-06T15:25:14Z")).toContain("2026");
  });

  it("shows a timestamp it cannot parse as it was stored", () => {
    expect(closedAtLabel("whenever")).toBe("whenever");
  });
});
