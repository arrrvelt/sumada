import { parseScoreInput } from "./score-input";

test("a whole number is valid", () => {
  expect(parseScoreInput("8", 10)).toEqual({ kind: "valid", value: 8 });
});

test("one decimal place is valid", () => {
  expect(parseScoreInput("8.5", 10)).toEqual({ kind: "valid", value: 8.5 });
});

test("two decimal places are rejected", () => {
  expect(parseScoreInput("8.25", 10)).toMatchObject({ kind: "invalid" });
});

test("0 is a real score", () => {
  expect(parseScoreInput("0", 10)).toEqual({ kind: "valid", value: 0 });
});

test("the criterion maximum is valid", () => {
  expect(parseScoreInput("10", 10)).toEqual({ kind: "valid", value: 10 });
});

test("above the maximum is rejected", () => {
  expect(parseScoreInput("10.5", 10)).toMatchObject({ kind: "invalid" });
});

test("the maximum is per criterion", () => {
  expect(parseScoreInput("10", 5)).toMatchObject({ kind: "invalid" });
  expect(parseScoreInput("10", 20)).toEqual({ kind: "valid", value: 10 });
});

test("a negative score is rejected", () => {
  expect(parseScoreInput("-1", 10)).toMatchObject({ kind: "invalid" });
});

test("empty input is empty, not invalid", () => {
  expect(parseScoreInput("", 10)).toEqual({ kind: "empty" });
  expect(parseScoreInput("   ", 10)).toEqual({ kind: "empty" });
});

test("non-numeric input is rejected", () => {
  expect(parseScoreInput("eight", 10)).toMatchObject({ kind: "invalid" });
  expect(parseScoreInput("8a", 10)).toMatchObject({ kind: "invalid" });
  expect(parseScoreInput("8.", 10)).toMatchObject({ kind: "invalid" });
});

test("surrounding spaces are ignored", () => {
  expect(parseScoreInput(" 8.5 ", 10)).toEqual({ kind: "valid", value: 8.5 });
});

test("every rejection explains itself", () => {
  const reasons = ["8.25", "-1", "11", "eight"].map((raw) => {
    const result = parseScoreInput(raw, 10);
    return result.kind === "invalid" ? result.reason : "";
  });

  for (const reason of reasons) {
    expect(reason.length).toBeGreaterThan(0);
  }
});
