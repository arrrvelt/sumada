import { formatResultNumber } from "./result-number";

test("a result number prints at two decimal places", () => {
  expect(formatResultNumber(96.6)).toBe("96.60");
  expect(formatResultNumber(100)).toBe("100.00");
  expect(formatResultNumber(0)).toBe("0.00");
});

test("float noise never reaches the organizer", () => {
  // The Ana/Ben case from ADR 0007: mathematically the same score, computed as
  // two different doubles. Both print the same, which is the point.
  expect(formatResultNumber(96.60000000000001)).toBe("96.60");
  expect(formatResultNumber(96.6)).toBe("96.60");
});

test("a repeating average is cut to two places, not rounded up a digit", () => {
  // Three sheets totalling 83, 79 and 88 give 83.33333333333333.
  expect(formatResultNumber(83.33333333333333)).toBe("83.33");
  expect(formatResultNumber(83.666666666666)).toBe("83.67");
});

test("two totals a rank apart can print the same number", () => {
  // The accepted cost of A3 + B3: ranking compares at four decimal places and
  // the screen prints two, so equal printed numbers never mean a shared rank.
  expect(formatResultNumber(96.6022)).toBe(formatResultNumber(96.6));
});
