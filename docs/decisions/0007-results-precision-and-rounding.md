# 0007. How are results rounded, and does rounding decide the ranking?

- **Status:** Accepted — part A: A3 (two decimal places); part B: B3 (rank compared at four decimal places)
- **Date:** 2026-12-06 (proposed), 2026-12-08 (accepted), 2026-12-16 (amended: what gets rounded, the breakdown view, and part B's reach)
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

**Nothing is rounded anywhere, and nothing displays a result.** There is no results screen; `rankContestants` has no caller outside its tests. The utilities in `src/tabulation/weighted.ts` return raw JavaScript numbers — IEEE-754 doubles — at every stage: `judgeTotal` sums `(score / c.max) * c.weight` (`:11-21`), `contestantScore` divides the sum of sheets by the sheet count (`:24-36`), and `rankContestants` sorts on those doubles directly with `b.score - a.score` (`:58`). `AGENTS.md` instructed, at the time these options were weighed, that display rounding was undecided and that calculations keep full precision; the decision below is what replaced that instruction.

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

A and B were answered separately, as this ADR required. **A3 + B3.**

### Part A — display rounding: A3, two decimal places

The organizer sees **two decimal places** — `96.60`. Not A2, which was the recommendation above.

### Part B — ranking precision: B3, compared at four decimal places

Calculations **keep full precision**; **ranking compares at four decimal places.**

**The four decimal places cover both numbers the comparator orders on: the contestant's total and the tie-break criterion average.** This ADR's own wording said only "ranking compares at four decimal places" and did not say whether the tie-break average was included. PR #22 (BELL-25) compared both at four places and flagged the reading as a judgement call rather than a decision. The **project owner ratified it on 2026-12-16**: leaving the tie-break on raw subtraction would reintroduce the `1e-14` defect one step later in the sort, where it is harder to see — a contestant placed ahead on float noise inside the tie-break is the same failure as being placed ahead on float noise inside the total, and part B exists to remove that failure, not to remove it from one of the two comparisons. This records what shipped; it changes no code and does not alter part B's choice of B3.

The owner confirmed this reading explicitly against B1, and it is worth saying why that confirmation was needed at all. His first answer, as recorded in BELL-18's *Owner's answers, recorded* comment of 2026-12-07, was:

> full precision, ranking compared at 4

That is B3's definition and not B1's, and the two are different answers, so the reading was put back to him rather than guessed. He confirmed B3 in BELL-18's *Owner confirmation 1 of 3* comment of 2026-12-08. **Excluding the `1e-14` float noise that currently decides placements is the point of the choice, not a side effect of it.** The table in the Context above — Ana's `96.60000000000001` beating Ben's `96.6` on a difference of `1.42e-14`, with the tie-break never running — is the behavior this decision exists to remove.

Choosing B3 also means **not** moving to B2. The screen can therefore print the same number twice at different ranks; see below.

### What gets rounded: the same rule everywhere a number appears

Part A asked a second question — whether the two decimal places apply to **the contestant's total only, or also to any per-judge or per-criterion number a breakdown view shows**. It was unanswered when this ADR was accepted and was carried to step 10's scoping. It is now settled: the **project owner chose it on 2026-12-16** — **the same rule everywhere a number appears.**

**Two decimal places on every result number the organizer sees**: the contestant's total, and equally any per-judge or per-criterion number shown beside it, wherever such a number is shown. The owner's reasoning: one rule is something an organizer can state without a footnote, where a total-only rule means explaining which numbers on the screen obey it and which do not.

This is the "simple answer" the Options section above named, and it settles the sub-choice without reopening A3. It binds any screen that prints a result number, including a breakdown view if one is built — the rule does not wait on that view, so the view is not a reason to leave the rule open.

### Not an ADR question, and now its own issue: the breakdown view itself

A3 + B3 ranks on finer precision than it displays, so two contestants can both print **`96.60`** and hold ranks 1 and 2 on a real gap — `0.0022`, say. This is B1's criticism in smaller form, and it is the accepted cost of A3 + B3. It also means [ADR 0006](0006-tie-behavior.md)'s shared-rank tie fires **less often** than the screen shows apparently-equal numbers.

Whether a breakdown view is built so the organizer can explain such an order is **not an option in any ADR**, and it was recorded here as step 10's open scope question. The **project owner answered it on 2026-12-16: it is out of step 10's scope, and it is its own issue.** It is filed as **BELL-31**, in Backlog, with step 10 shipping as its entry criterion. The owner's reasoning: a breakdown is worth designing against a results screen that exists rather than against a guess at one, so the commitment is to the follow-up, not to a design made now.

So step 10 ships the ranked totals without a breakdown, and the question of what a breakdown shows belongs to BELL-31. It gates nothing here.

[ADR 0005](0005-results-completeness.md) and [ADR 0006](0006-tie-behavior.md) are Accepted alongside this one. Step 10 needed all three, and 0006 depended on part B.

## Consequences

This ADR changed no code, no SQL and no screens itself. Everything below is follow-on work, each piece its own issue, and **part B's comparator has since shipped** in PR #22 (BELL-25). What step 10 must do is still ahead of it. **Nothing in this ADR is undecided**: the three questions it left open — what gets rounded, the breakdown view's scope, and part B's reach — were all answered by the owner on 2026-12-16 and are recorded above.

### Done: the comparator (BELL-25)

- **`rankContestants`' comparator compares at four decimal places** — **done** in PR #22. It previously sorted on raw doubles with `b.score - a.score`; both the total and the tie-break average now pass through `forComparison` (`src/tabulation/weighted.ts:109-111`), which rounds to four places for the comparison alone. **Covering both numbers is the decided behavior**, ratified by the owner on 2026-12-16 — see part B above. Being a change to calculation semantics and to the meaning of its order, `AGENTS.md` made it its own issue rather than a side change in step 10, and it shipped with the tests that required — **mathematically-equal totals that differ in floating point** (the Ana/Ben case above), **and ties at exactly four decimal places.**
- **Full precision is kept everywhere else.** `judgeTotal` and `contestantScore` are not rounded; four decimal places is a comparison precision, not a storage or calculation precision. The four is a magic number, and it is named and justified where it lives: `RANK_COMPARISON_DECIMALS` (`src/tabulation/weighted.ts:11-15`).

### What step 10 must do (BELL-21)

- **Display totals at two decimal places.** Nothing in the code rounds anything for storage or display today — the comparator's rounding is internal to the comparison — so this is new display formatting with no existing behavior to preserve.
- **Apply the two decimal places to every result number the screen shows**, not the total alone — see "What gets rounded" above. Step 10 **implements** this rule; it does not decide it, and it may not narrow it.
- **Ship without a breakdown view.** Its scope is settled as out of step 10 and filed as **BELL-31** — see above. Step 10 neither builds it nor re-scopes it.

### Accepted costs

- The second decimal of an average of one-decimal judgements is not a quantity any judge intended to express, and `96.60` versus `96.57` is a distinction nobody set out to make. A3 was chosen knowing that.
- Two contestants printing the same number can hold different ranks. B3 was chosen knowing that, and it is why a breakdown was worth filing as **BELL-31** rather than dropping. Until that ships, an order the printed totals do not explain is something the organizer cannot see the reason for on the screen — accepted, with step 10 shipping first on purpose.

### Documentation this decision changes

- `AGENTS.md` § "Open decisions" item 6 said "Display rounding. Do not add rounding rules; keep full precision in calculations." Both halves are now decided, so that line was amended in the same PR as this acceptance.
- `docs/tabulator-plan.md` §10 question 5 moved from open to settled, in both its parts.
- The 2026-12-16 amendment above carried its three answers into the same files — `AGENTS.md` item 6 no longer carries "what gets rounded" as an open sub-choice, `docs/tabulator-plan.md` §10 records the rounding rule and both answers under "Step 10's scoping: settled", and `docs/roadmap.md` and `docs/product.md` state the rule with the breakdown named as BELL-31.
