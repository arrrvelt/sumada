# 0007. How are results rounded, and does rounding decide the ranking?

- **Status:** Accepted — part A: A3 (two decimal places); part B: B3 (rank compared at four decimal places). Every question this ADR raised is answered, the two gap-display readings included; **nothing in it is Proposed.**
- **Date:** 2026-12-06 (proposed), 2026-12-08 (accepted), 2026-12-16 (amended: what gets rounded, the breakdown view, part B's reach, and how an apparently-equal order is explained — the last of those raised two display questions), 2026-12-17 (accepted: both of those two, as recommended)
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

What the rule binds is a number that says **what a contestant scored**. A difference between two such numbers is not one of them; see "the gap, not more digits" below, which is why that answer costs this one nothing.

### How an apparently-equal order is explained: the gap, not more digits

A3 + B3 ranks on finer precision than it displays, so two contestants can both print **`96.60`** and hold ranks 1 and 2 on a real gap — `0.0022`, say. This is B1's criticism in smaller form, and it is the accepted cost of A3 + B3. It also means [ADR 0006](0006-tie-behavior.md)'s shared-rank tie fires **less often** than the screen shows apparently-equal numbers.

How the organizer sees the reason for such an order was left open here. The **project owner answered it on 2026-12-16: show the gap between the two contestants, not more decimal places on each total.** Two contestants both printing `96.60` stay printed as `96.60`, and the screen says one of them is **ahead by `0.0022`**. The difference is shown as a difference; neither score gains a digit.

His reasoning, and the reason this is recorded rather than built quietly: it is what keeps the one-rule-everywhere answer above intact. **A difference between two totals is not a result number.** The two decimal places bind every number that says what a contestant scored; a gap says how far apart two of them are, which is a different quantity, so it can carry its own precision while the organizer still states one rule for score numbers without a footnote. Revealing four-place totals was the alternative, and it is the one he turned down — it answers the same question by giving the organizer two rounding rules to explain.

The choice decides nothing about ranking. The order is settled where it always was, at four decimal places inside `rankContestants`; the gap only reports it. One thing follows directly:

**A gap is only ever shown between contestants at different ranks.** Where contestants genuinely share a rank the screen says *tied*, from the `tied` flag [ADR 0006](0006-tie-behavior.md) requires — never from a gap of zero, and never from two totals that print the same. An apparently-equal order and a real tie are different things and must read differently.

Two display questions the choice implies were left open here. The **project owner answered both on 2026-12-17, taking both recommendations**; they are recorded below.

#### Accepted: what precision the gap prints at — the totals as the comparator saw them

**Status: Accepted — project owner, 2026-12-17. He took the recommended reading.**

`0.0022` cannot be shown at two decimal places; it would print `0.00` and explain nothing. So the gap needs a precision of its own, and the obvious candidate is **four decimal places**, matching `RANK_COMPARISON_DECIMALS` — the precision the order was actually decided at. The sharper question underneath it was **which two numbers get subtracted**, and the two readings differ in a case that matters:

- **The totals as the comparator saw them** — each rounded to four places, then subtracted. **Recommended, and this is what he chose.** The gap shown is then exactly the gap that placed them, its smallest possible non-zero value is `0.0001`, and it can never print as `0.0000` beside two different ranks.
- **The raw full-precision totals**, printed at four places. **Turned down.** Truer to what is stored, and for an ordinary pair it prints the same thing. But a raw gap finer than four decimal places **can** exist: two totals sitting either side of a four-place rounding boundary — `96.6000499…` and `96.60005` — round to `96.6000` and `96.6001`, so they hold different ranks on a raw difference of about `1e-10`. Printed at four places that reads `0.0000`, which puts the unexplained order this change exists to remove inside the explanation itself. That is why it was not recommended and not chosen.

So, to the question of whether a gap finer than four places can exist and what is printed if so: under the accepted reading **no** — contestants the total separated differ by at least `0.0001` at the compared precision. Under the rejected raw reading it would have been **yes, printing `0.0000`**.

**One cost of this reading, stated before it was approved and now paid on BELL-31:** the four-place rounding lives in `src/tabulation/weighted.ts` as the unexported `forComparison`, and BELL-31 was written to leave that file alone. Subtracting the totals *as the comparator saw them* means the gap has to be rounded by the same function at the same precision that decided the order, so BELL-31 either reads the rounding from there or restates it in `src/lib/`. That was left as a build question rather than decided here, and **the owner has since settled it on BELL-31**: `forComparison` becomes exported and imported, rather than the four being restated where two copies could drift. **BELL-31 carries the scope of that authorization** — which export, what else in `src/tabulation/` it does not cover, and why — and is the place to read it. It shipped that way: `forComparison` and `RANK_COMPARISON_DECIMALS` are exported, their bodies, callers and values unchanged, and `src/lib/result-gap.ts` imports both rather than naming the four itself.

#### Accepted: when the gap is shown — only when the two totals print identically

**Status: Accepted — project owner, 2026-12-17. He took the recommended reading.**

- **Only when the two totals print identically at two decimal places**, and the order would otherwise look arbitrary. **Recommended, and this is what he chose.** The gap exists to explain an order the printed numbers do not; where they already explain it, `ahead by 2.4000` beside `96.60` and `94.20` adds nothing and competes with the numbers that matter. It keeps the screen quiet and is still sayable in one sentence: when two totals print the same, the screen says who is ahead and by how much. The condition keys on **the printed numbers being equal**, not on the raw gap being small — deliberately, so it fires exactly where the screen looks arbitrary. Where three or more contestants print the same total, each adjacent pair carries its own gap.
- **Always, beside every adjacent pair.** **Turned down.** One rule rather than a condition, nothing to test for, and the organizer meets it before they need it. Against: a four-place number beside every row of a phone screen, nearly all of them explaining an order the totals already explained, and it quietly suggests the fourth decimal matters in general — the impression A3 was chosen to avoid. That is why it was not recommended and not chosen.

A case neither option covers, named so BELL-31 does not have to guess, and **accepted alongside them on 2026-12-17**: two contestants **equal at four decimal places on the total** can still be separated by the tie-break criterion average ([ADR 0006](0006-tie-behavior.md)). Their gap on the total is `0.0000` and the total is not what separated them, so a gap is the wrong thing to print — the screen says the tie-break criterion decided it. **This arises in code since BELL-37**, which wired `events.tie_break_criterion_id` into the ranking: `eventResults` passes the organizer's declared criterion as `tieBreakerId`, so a pair the total cannot separate can hold two ranks, and a test exercises the statement from a real ranking rather than from a constructed pair.

### Not an ADR question, and now its own issue: the screen that explains it

Whether anything is built so the organizer can explain such an order is **not an option in any ADR**, and it was recorded here as step 10's open scope question. The **project owner answered it on 2026-12-16: it is out of step 10's scope, and it is its own issue.** It is filed as **BELL-31**, with step 10 shipping as its entry criterion. The owner's reasoning: it is worth designing against a results screen that exists rather than against a guess at one, so the commitment was to the follow-up, not to a design made then.

Step 10 has since shipped (PR #25) and the design is now chosen, so **what BELL-31 builds is no longer a breakdown view.** A per-judge or per-criterion breakdown was one of three options put to the owner on 2026-12-16; he took the gap instead, because it explains every ambiguous order rather than most of them and costs a change to one screen rather than a new one. **BELL-31 now builds the gap on the organizer's existing results screen** (`src/app/results/[id].tsx`): the gap as a tested pure function in `src/lib/`, read off the full-precision score `eventResults` already returns, with no new route and no ranking or rounding semantics moved. It was blocked on this amendment, because the two readings above are things it must not guess; both were accepted on 2026-12-17, and **it has since shipped**, implementing them. A breakdown view is not scheduled work.

So step 10 shipped the ranked totals without either, and nothing here gates it.

[ADR 0005](0005-results-completeness.md) and [ADR 0006](0006-tie-behavior.md) are Accepted alongside this one. Step 10 needed all three, and 0006 depended on part B.

## Consequences

This ADR changed no code, no SQL and no screens itself. Everything below is follow-on work, each piece its own issue, and three pieces have since shipped: **part B's comparator** in PR #22 (BELL-25), **step 10's results screen** in PR #25 (BELL-21), and **the gap** (BELL-31). **Four questions this ADR left open were answered by the owner on 2026-12-16** — what gets rounded, the breakdown view's scope, part B's reach, and how an apparently-equal order is explained — and all four are recorded above. The last of those implied **two display questions, and he answered both on 2026-12-17**, taking both recommendations: the gap prints the difference of the totals as the comparator saw them, and it is shown only where two totals print identically. **Nothing in this ADR is undecided**, so BELL-31 is no longer blocked by it — it implements these readings rather than picking them.

### Done: the comparator (BELL-25)

- **`rankContestants`' comparator compares at four decimal places** — **done** in PR #22. It previously sorted on raw doubles with `b.score - a.score`; both the total and the tie-break average now pass through `forComparison` (`src/tabulation/weighted.ts:109-111`), which rounds to four places for the comparison alone. **Covering both numbers is the decided behavior**, ratified by the owner on 2026-12-16 — see part B above. Being a change to calculation semantics and to the meaning of its order, `AGENTS.md` made it its own issue rather than a side change in step 10, and it shipped with the tests that required — **mathematically-equal totals that differ in floating point** (the Ana/Ben case above), **and ties at exactly four decimal places.**
- **Full precision is kept everywhere else.** `judgeTotal` and `contestantScore` are not rounded; four decimal places is a comparison precision, not a storage or calculation precision. The four is a magic number, and it is named and justified where it lives: `RANK_COMPARISON_DECIMALS` (`src/tabulation/weighted.ts:11-15`).

### Done: step 10's results screen (BELL-21)

- **Totals print at two decimal places** — **done** in PR #25. Nothing in the code rounded anything for storage or display before it, and the comparator's rounding is internal to the comparison, so this was new display formatting with no existing behavior to preserve. It lives in `src/lib/result-number.ts` as `RESULT_DECIMALS` and `formatResultNumber`.
- **The two decimal places apply to every result number the screen shows**, not the total alone — see "What gets rounded" above. Step 10 **implemented** this rule; it did not decide it and did not narrow it.
- **It shipped without a breakdown view**, as its scope settled — see above. What explains an apparently-equal order is the gap, built on this screen by **BELL-31** to the two readings accepted above.

### Done: the gap (BELL-31)

- **The screen states the gap where two adjacent contestants hold different ranks but their totals print the same** — **done**. Both totals keep printing `96.60` and a line says one is ahead by `0.0022`, so no result number gained a digit and `RESULT_DECIMALS` is unchanged. The decision and the arithmetic are a pure module with tests, `src/lib/result-gap.ts`; the screen only renders the sentence.
- **It implements the two readings accepted above rather than choosing them.** The gap is `forComparison(forComparison(ahead) - forComparison(behind))` — the two totals rounded by the comparator's own function at the comparator's own precision, then subtracted, with the difference rounded once more so the number carries no float dust and "equal at four places" stays an exact test rather than one against an epsilon. Both operands are already four-place values, so that third rounding cannot change whether the gap is zero; it only keeps the `96.6022 - 96.6` remainder out of the number shown. It is shown only where `formatResultNumber` prints the two totals identically.
- **Nothing stored or returned started being rounded, and no ranking or rounding semantics moved.** The gap is derived for display from the full-precision `score` that `eventResults` already returns. The only change to `src/tabulation/weighted.ts` is `export` on `forComparison` and on `RANK_COMPARISON_DECIMALS` — no body, caller, value or return changed, and BELL-32's tests pinning the four passed untouched.
- **A shared rank is still read from the `tied` flag** (ADR 0006). Contestants who share a rank get no gap at all, so a real tie and an apparently-equal order read differently. The Ana/Ben case above is the test for it: the comparator shares their rank, so the screen says *tied* and states no gap.
- **The tie-break statement accepted alongside the two readings is implemented, and reachable since BELL-37.** Two contestants equal at four places but a rank apart are told the tie-break decided it rather than shown `0.0000`. It was unreachable while no caller passed `tieBreakerId`; `eventResults` now passes the organizer's declared criterion, and a test drives the statement from a real ranking.

### Accepted costs

- The second decimal of an average of one-decimal judgements is not a quantity any judge intended to express, and `96.60` versus `96.57` is a distinction nobody set out to make. A3 was chosen knowing that.
- Two contestants printing the same number can hold different ranks. B3 was chosen knowing that, and it is why the follow-up was worth filing as **BELL-31** rather than dropping. **How that cost is paid is now chosen** (2026-12-16): the screen states the gap that separated the pair — both totals keep printing `96.60`, and a line says one is ahead by `0.0022` — rather than revealing finer totals, so the cost is absorbed without a second rounding rule. **BELL-31 has shipped, so it is paid**: an order the printed totals do not explain now carries the reason on the screen. Step 10 shipped first on purpose, and the gap was built against the screen it shipped.

### Documentation this decision changes

- `AGENTS.md` § "Open decisions" item 6 said "Display rounding. Do not add rounding rules; keep full precision in calculations." Both halves are now decided, so that line was amended in the same PR as this acceptance.
- `docs/tabulator-plan.md` §10 question 5 moved from open to settled, in both its parts.
- The 2026-12-16 amendment above carried its three answers into the same files — `AGENTS.md` item 6 no longer carries "what gets rounded" as an open sub-choice, `docs/tabulator-plan.md` §10 records the rounding rule and both answers under "Step 10's scoping: settled", and `docs/roadmap.md` and `docs/product.md` state the rule with the breakdown named as BELL-31.
- The gap answer, same date, went into the same four files again: they now name **the gap** rather than a breakdown view as what BELL-31 builds, and each carried the two display questions as open while they were. `docs/decisions/0005-results-completeness.md` stopped listing "what a breakdown view shows" as the open follow-up, because no breakdown view is scheduled.
- Accepting those two on 2026-12-17 went into the same four files a third time: `AGENTS.md` item 6 and its section no longer carry anything as pending, and `docs/tabulator-plan.md` §10, `docs/product.md` and `docs/roadmap.md` state the two readings as settled. `AGENTS.md` § "Open decisions" is where an agent looks to find out whether something is settled, so it is the file that most has to agree.
