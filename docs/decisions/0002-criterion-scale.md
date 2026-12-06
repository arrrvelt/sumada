# 0002. Criterion scale: 0 to the criterion maximum, one decimal place

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** project owner
- **Relates to:** BELL-11, BELL-12; open question 1 in `docs/tabulator-plan.md` §10; Phase 1 step 9 (judge scoresheet); [ADR 0003](0003-score-lifecycle.md), which depends on this scale's minimum

## Context

Phase 1 step 9 is the judge scoresheet, and it does not exist yet — `src/app/judge.tsx:51-53` is still the placeholder. So the scale a judge enters a score on has to be settled before the inputs are written.

What the repository fixes today, and what it leaves open:

- **Each criterion carries its own maximum.** `criteria` has `weight numeric not null` and `max numeric not null` (`supabase/migrations/0001_initial_schema.sql:16-22`). The organizer sets both when adding a criterion on the event screen, which requires a max above 0 (`src/app/event/[id].tsx:88-100`) and uses a numeric keyboard for both fields (`src/app/event/[id].tsx:198-205`). So "the maximum" is per criterion, not a single app-wide 10 or 100.
- **The stored type allows any precision.** `scores.score` is `numeric not null` (`supabase/migrations/0001_initial_schema.sql:51-58`) with no check constraint, so the database accepts `8.5`, `8.25` and `-3` equally. Nothing in the schema or the app enforces a minimum, a maximum or an increment today.
- **Tabulation divides by the criterion maximum.** `judgeTotal` sums `(score / c.max) * c.weight` (`src/tabulation/weighted.ts:11-21`), so the scale's shape affects the weighted total directly.

The owner had already confirmed that decimal scores are allowed rather than whole numbers only. Two details remained: how many decimal places, and what the minimum is. Both are answered here.

The setting matters for the answer. A judge enters scores on a phone, live, often while the contestant is still performing. Every extra keystroke and every extra chance to mistype costs time at the worst moment.

## Options

### How many decimal places

#### 1. Whole numbers only

- **For:** fastest possible entry, and no rounding questions anywhere.
- **Against:** the owner had already ruled this out. On a short scale — 10 points across several criteria — whole numbers produce ties often, and the judge cannot express "better than a 7, not quite an 8."

#### 2. One decimal place — `8.5`

- **For:** removes most ties while adding at most two keystrokes; a half-point is how judges already talk about scores out loud; the value is easy to read back on a small screen.
- **Against:** some ties survive, so a tie-break rule is still needed (open question 4).

#### 3. Two decimal places — `8.25`

- **For:** ties become very unlikely.
- **Against:** more typing per score and more chance of a typo, for precision a judge is unlikely to actually hold an opinion at. It also invites a false sense of accuracy in the results, and a mistyped `8.25` for `8.5` is harder to spot than a mistyped `8.5`.

### What is the minimum score

#### 4. Minimum of 0

- **For:** the obvious, explainable scale — a criterion runs from nothing to its maximum. "0 out of 10" is what a judge expects to be able to give for a performance that did not happen or did not meet the criterion at all. No arithmetic surprises: the weighted contribution of the lowest score is zero.
- **Against:** 0 is also what `judgeTotal` substitutes for a score that is absent (`src/tabulation/weighted.ts:17`), so a deliberate zero and a missing score become indistinguishable at that point. See the consequences below, which is where this cost is paid.

#### 5. A minimum above 0 — for example 1 to 10

- **For:** makes `0` an impossible score, so "0 or absent" would unambiguously mean "not scored." That is a free completeness marker, which matters more than usual here because [ADR 0003](0003-score-lifecycle.md) chose autosave with no per-judge submit, so nothing else marks a judge as finished.
- **Against:** it is a scale shaped around a tabulation detail rather than around judging. It takes away the judge's ability to award a true zero, and a floor of 1 on a weighted average means no contestant can score zero on a criterion they genuinely failed. It also needs explaining to every judge and organizer, forever.

## Decision

**One decimal place, and a minimum of 0.**

- A score runs from **0 to the criterion's configured `max`**, inclusive.
- A judge may enter **one decimal place** — for example `8.5`. Two or more decimal places are not part of the scale.
- Decimals remain optional: `8` is a valid score.
- The maximum stays per criterion, as the schema and the event screen already have it. This ADR does not introduce an app-wide maximum.

Whole numbers only (option 1) was already rejected by the owner. Two decimal places (option 3) was rejected as more typing and more typo risk for precision judges do not hold. A minimum above 0 (option 5) was rejected: the owner chose a scale that reads naturally to the people using it over one shaped to make a missing score detectable, and took the cost below knowingly.

## Consequences

1. **A deliberate 0 and a missing score produce the same weighted total.** This is the known, accepted cost of the minimum of 0, and it is not an open question. `judgeTotal` takes one judge's scores as `Record<string, number>` and reads `scores[c.id] ?? 0` (`src/tabulation/weighted.ts:11-21`), so a criterion absent from that object contributes `(0 / max) * weight` — exactly what a genuine zero contributes. `criterionAverage` (`src/tabulation/weighted.ts:63-72`) has the same shape for the tie-break value.

2. **The ambiguity lives in the in-memory shape, not in the database.** `scores` holds one row per judge, contestant and criterion, unique on that triple (`supabase/migrations/0001_initial_schema.sql:51-58`). A score a judge never entered has no row at all, so "scored 0" and "not scored" are genuinely distinguishable in the data. It is `Record<string, number>` that cannot represent "absent" separately from a value, and so collapses the two. Keeping that distinction is therefore a property of the code between the database and `judgeTotal`.

3. **Code that loads scores for tabulation must preserve row presence.** Do not fill missing criteria with 0 before handing a sheet to `judgeTotal`. Count which rows exist separately from summing their values: presence comes from the rows returned, totals come from `judgeTotal`. This is a constraint on step 9 and step 10, not a change to the tabulation utilities — their semantics are not to change without an issue that asks for it (`AGENTS.md`).

4. **Open question 3 must define completeness in terms of which score rows exist.** When results are complete, and how missing or partial scores affect rankings, has to be answered by asking which `scores` rows are present — never by inspecting score values. With a minimum of 0, a value of 0 cannot be read as "not scored." Question 3 stays open; this is a constraint on how it may be answered.

5. **The scoresheet has to enforce the scale where scores are written.** A judge's input must be held to 0 ≤ score ≤ the criterion's `max`, at one decimal place. Whether that is enforced in the app only, or also as a database check constraint on `scores.score`, is for the implementation to decide; a check constraint would be a new numbered migration under [ADR 0001](0001-schema-file-rerunnability.md), not an edit to the initial one.

6. **Display rounding is not decided here.** How a weighted total or an average is rounded on the results screen is open question 5. This ADR fixes what a judge may *enter*, which is a separate question from what the organizer *sees*.

7. **This ADR changes no code and no SQL.** The scale takes effect when step 9 builds the scoresheet.
