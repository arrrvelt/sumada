// Reading what a judge typed into one criterion's score box.
// The scale comes from ADR 0002 (docs/decisions/0002-criterion-scale.md):
// a score runs from 0 to that criterion's own max, with at most one decimal place.
//
// "empty" is its own answer, not an error: clearing a box is how a judge says
// "I have not scored this", which is never the same as scoring 0.

export type ScoreInput =
  | { kind: "empty" }
  | { kind: "valid"; value: number }
  | { kind: "invalid"; reason: string };

// Digits, an optional minus sign, and an optional decimal part. Anything else
// is not a number we can read.
const NUMBER = /^-?\d+(?:\.(\d+))?$/;

export function parseScoreInput(raw: string, max: number): ScoreInput {
  const text = raw.trim();

  if (text === "") {
    return { kind: "empty" };
  }

  const match = NUMBER.exec(text);
  if (!match) {
    return { kind: "invalid", reason: "Enter a number, like 8 or 8.5." };
  }

  const decimals = match[1] ?? "";
  if (decimals.length > 1) {
    return { kind: "invalid", reason: "Use one decimal place at most, like 8.5." };
  }

  const value = Number(text);
  if (value < 0) {
    return { kind: "invalid", reason: "A score cannot be below 0." };
  }
  if (value > max) {
    return { kind: "invalid", reason: `The most you can give here is ${max}.` };
  }

  return { kind: "valid", value };
}
