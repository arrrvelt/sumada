import {
  declaredCriterionId,
  isDeclaredCriterion,
  isNoTieBreakDeclared,
  tieBreakOf,
  UNKNOWN_TIE_BREAK,
} from "./tie-break";

describe("tieBreakOf", () => {
  it("reads a null column as no tie-break criterion declared", () => {
    expect(tieBreakOf(null)).toEqual({ kind: "unset" });
  });

  it("reads a criterion id as declared, and keeps it", () => {
    expect(tieBreakOf("criterion-1")).toEqual({
      kind: "declared",
      criterionId: "criterion-1",
    });
  });

  it("reads a missing field as unknown rather than as unset", () => {
    expect(tieBreakOf(undefined)).toEqual({ kind: "unknown" });
  });
});

describe("isDeclaredCriterion", () => {
  it("recognizes the declared criterion", () => {
    expect(isDeclaredCriterion(tieBreakOf("criterion-1"), "criterion-1")).toBe(
      true,
    );
  });

  it("does not recognize another criterion of the same event", () => {
    expect(isDeclaredCriterion(tieBreakOf("criterion-1"), "criterion-2")).toBe(
      false,
    );
  });

  it("recognizes nothing while nothing is declared", () => {
    expect(isDeclaredCriterion(tieBreakOf(null), "criterion-1")).toBe(false);
  });

  it("recognizes nothing before the event has loaded", () => {
    expect(isDeclaredCriterion(UNKNOWN_TIE_BREAK, "criterion-1")).toBe(false);
  });
});

describe("isNoTieBreakDeclared", () => {
  it("is true once the event is known to have none", () => {
    expect(isNoTieBreakDeclared(tieBreakOf(null))).toBe(true);
  });

  it("is false while a criterion is declared", () => {
    expect(isNoTieBreakDeclared(tieBreakOf("criterion-1"))).toBe(false);
  });

  it("is false before the event has loaded, so it is not shown as chosen", () => {
    expect(isNoTieBreakDeclared(UNKNOWN_TIE_BREAK)).toBe(false);
  });
});

describe("declaredCriterionId", () => {
  it("gives the ranking the declared criterion", () => {
    expect(declaredCriterionId(tieBreakOf("criterion-1"))).toBe("criterion-1");
  });

  it("gives it nothing while nothing is declared", () => {
    expect(declaredCriterionId(tieBreakOf(null))).toBeUndefined();
  });

  it("gives it nothing before the event has loaded", () => {
    expect(declaredCriterionId(UNKNOWN_TIE_BREAK)).toBeUndefined();
  });
});
