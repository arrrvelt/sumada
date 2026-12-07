# 0007. How are results rounded, and does rounding decide the ranking?

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** project owner
- **Relates to:** BELL-18; open question 5 in `docs/tabulator-plan.md` §10; Phase 1 step 10 (organizer results and ranking); [ADR 0002](0002-criterion-scale.md), which fixed what a judge may enter and explicitly left display rounding here; [ADR 0006](0006-tie-behavior.md), whose ties only exist at the precision this ADR chooses; [ADR 0005](0005-results-completeness.md), the third question step 10 needs

## Context

### Two decisions, not one

This ADR contains two separate questions, and they must be answered separately:

- **A. Display rounding** — how many digits the organizer sees.
- **B. Ranking precision** — what precision decides who is ahead of whom.

They are not the same decision and answering one does not answer the other. A results screen can print `96.6` for both contestants and still rank one above the other, because the order was decided on digits it did not print. Say which of A and B each answer applies to; do not blur them. The sections below are split accordingly.

Do not carry rounding rules over from the older tabulator plan. It is historical source material and its numbers are not decisions (`AGENTS.md`).

### What the code does today

**Nothing is rounded anywhere, and nothing displays a result.** There is no results screen; `rankContestants` has no caller outside its tests. The utilities in `src/tabulation/weighted.ts` return raw JavaScript numbers — IEEE-754 doubles — at every stage: `judgeTotal` sums `(score / c.max) * c.weight` (`:11-21`), `contestantScore` divides the sum of sheets by the sheet count (`:24-36`), and `rankContestants` sorts on those doubles directly with `b.score - a.score` (`:58`). `AGENTS.md` currently instructs that display rounding is undecided and that calculations keep full precision; a decision here is what would replace that instruction.

So the displayed number is entirely a choice, and there is no existing behavior to preserve. Two facts about the numbers that choice has to deal with, both verified against the current code:

**Totals do not land on neat values.** [ADR 0002](0002-criterion-scale.md) allows one decimal place in a score, but the total is a weighted sum divided by the judge count, and neither division is guaranteed to be clean. On the test file's criteria, three judges whose sheets total 83, 79 and 88 give the contestant a score of `83.33333333333333`. A criterion whose `max` does not divide its `weight` evenly — Q&A worth 20% out of 3 — produces repeating values from a single sheet.

**Full precision contains noise, and today it decides ranks.** Criteria Talent 50/max 10, Poise 30/max 10, Q&A 20/max 3; one sheet each:

| Contestant | Talent | Poise | Q&A | Exact total | What the code computes |
|---|---|---|---|---|---|
| Ana | 9.8 | 9.2 | 3.0 | 96.6 | `96.60000000000001` |
| Ben | 9.9 | 9.7 | 2.7 | 96.6 | `96.6` |

Mathematically these are the same score. The comparator sees a difference of `1.42e-14` and ranks Ana first. At one or two decimal places both print as `96.6` / `96.60`, so the screen would show identical numbers in different ranks. The difference is not in the scores — it is in the order the additions happened to be performed.

## Options

Two sets, one per decision. Answer both.

### A. Display rounding — how many digits the organizer sees

#### A1. Whole numbers

- **For:** easiest to read on a phone and to read out loud; implies no precision the judging does not hold.
- **Against:** throws away the decimal place ADR 0002 bought deliberately. Contestants on 96.4 and 96.6 both print 96, so the screen shows a tie that is not one — the worst failure mode of the three, because it manufactures ties rather than revealing them.

#### A2. One decimal place — `96.6`

- **For:** matches the precision a judge enters at (ADR 0002), so nothing on the screen claims more accuracy than the inputs have. Short enough to read out.
- **Against:** a weighted average over several judges genuinely carries more resolution than its inputs, and one decimal discards some of it, so visible ties will be more common than real ones. That is only a problem if B is answered so that display precision decides rank.

#### A3. Two decimal places — `96.60`

- **For:** visible ties become rare, and the organizer can see a real separation that one decimal would hide.
- **Against:** invites a false sense of accuracy — the second decimal of an average of one-decimal judgements is not a meaningful quantity — and `96.60` versus `96.57` is a distinction no judge intended to express. Longer to read out.

Also decide **what** gets rounded: the contestant's total only, or also any per-judge or per-criterion numbers a breakdown view shows. The simple answer is the same rule everywhere a number appears.

### B. Ranking precision — what decides who is ahead

#### B1. Rank on full precision (today's behavior)

Compare the raw doubles, as `rankContestants` does now.

- **For:** no change to any code, and no genuine difference is ever discarded, however small.
- **Against:** differences of `1e-14` decide placements, as the table above shows. The organizer sees two equal numbers ranked differently with no explanation, the result is not reproducible if the addition order changes, and [ADR 0006](0006-tie-behavior.md)'s tie handling almost never triggers — so whatever is chosen there would sit unused while the problem it exists for keeps happening invisibly.

#### B2. Rank on the displayed precision

Round to the A-chosen digits first, then compare. What the organizer sees is what decides the order.

- **For:** the screen is self-consistent: equal numbers mean equal rank, and a visible difference is a real one. It makes ties genuine and visible, which is exactly what ADR 0006 is for. Float noise disappears.
- **Against:** real, if small, differences are deliberately discarded — under A2 anything inside 0.05 becomes a tie, which with few judges will happen. It is a calculation-semantics change to `rankContestants`, so it needs its own issue and tests (`AGENTS.md`). Combined with A1 it would be clearly wrong; it only makes sense with A2 or A3.

#### B3. Rank on a fixed precision finer than the display

Compare at a set precision — say 4 decimal places, or an epsilon of `1e-9` — independent of how many digits are printed.

- **For:** removes float noise without collapsing differences anyone cares about, so genuine near-ties still separate while `1.42e-14` does not. Ties become real but stay rare.
- **Against:** the screen can show two identical numbers in different ranks again — B1's problem, smaller but not gone — which then needs a breakdown view or an explanation so the organizer can say why. It is also the hardest of the three to explain, and it adds a magic number that has to be justified, documented and tested. Same calculation-semantics change and issue as B2.

## Recommendation

**A2 (one decimal place) with B3 (rank at a fixed finer precision, 4 decimal places).** The owner decides; this is the reasoning.

A2 because the displayed number should not claim more than the judging holds, and one decimal is how the scores were entered and how judges talk. A3 is a reasonable alternative and becomes the better one if paired with B2, since more printed digits means fewer discarded differences. A1 is not recommended at all: it creates ties out of real separations, which is the one error that cannot be fixed by anything decided in ADR 0006.

B3 because the noise in the table above is not a scoring difference and should never place a contestant, while a gap of 0.03 between two contestants might be one and should not be erased. Four decimal places is far below anything a judging panel distinguishes and far above the `1e-14` that floating-point arithmetic introduces.

B2 is the honest alternative, and the right choice if the owner would rather the screen never contradict itself than preserve small differences — under B2 two numbers that print the same always share a rank, which is easier to defend out loud than any epsilon. Choosing B2 makes [ADR 0006](0006-tie-behavior.md)'s answer matter in practice, because ties will occur.

**Either B2 or B3 changes `rankContestants`** — its comparator and the semantics of its order — so it needs an issue that asks for it, with tests covering mathematically-equal totals that differ in floating point, and ties at the chosen precision (`AGENTS.md`). B1 is the only option that needs no code change, and it is the option that leaves the problem in place.

## Decision

_Pending the owner's choice._

Answer A and B separately. Choosing an option here does not accept [ADR 0005](0005-results-completeness.md) or [ADR 0006](0006-tie-behavior.md); step 10 needs all three, and ADR 0006 in particular depends on B.

## Consequences

To be recorded once the decision is made. This ADR changes no code, no SQL and no screens.
