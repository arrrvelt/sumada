# 0006. What does the organizer's results screen show when two contestants tie?

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** project owner
- **Relates to:** BELL-18; open question 4 in `docs/tabulator-plan.md` §10; Phase 1 step 10 (organizer results and ranking); [ADR 0002](0002-criterion-scale.md), which chose one decimal place partly to make ties rarer; [ADR 0007](0007-results-precision-and-rounding.md), which decides what counts as equal in the first place and so bounds this question; [ADR 0005](0005-results-completeness.md), the third question step 10 needs

## Context

Two contestants finish on the same total. What does the organizer see, and who decides the order?

[ADR 0002](0002-criterion-scale.md) already reduced how often this happens — one decimal place instead of whole numbers — and recorded that it does not remove it: "some ties survive, so a tie-break rule is still needed (open question 4)." This is that question.

### What the code does today

There is no results screen. Nothing in `src/app` calls `rankContestants`; its only callers are its tests. So the behavior below is what step 10 would inherit, not what anyone currently sees.

`rankContestants` (`src/tabulation/weighted.ts:39-61`) does three things that matter here:

1. **Ranks are always distinct.** The final line is `ranked.map((item, index) => ({ ...item, rank: index + 1 }))` (`src/tabulation/weighted.ts:60`). Two contestants on identical totals get rank 1 and rank 2. There is no shared rank, and nothing anywhere records that a tie occurred.
2. **The tie-break is optional and has no source.** `rankContestants` takes an optional `tieBreakerId` and, when given one, stores each contestant's plain average on that criterion as `tieBreak` (`src/tabulation/weighted.ts:42,53`, `criterionAverage` at `:63-72`). The sort is `b.score - a.score || b.tieBreak - a.tieBreak` (`src/tabulation/weighted.ts:58`). Nothing stores which criterion that should be: `criteria` has `name`, `weight` and `max` and no tie-break flag (`supabase/migrations/0001_initial_schema.sql:16-22`), and `events` has no such column either. The parameter exists; the configuration behind it does not.
3. **When nothing separates two contestants, input order wins silently.** With no `tieBreakerId`, every `tieBreak` is `0`, so the comparator returns `0` and `Array.prototype.sort` — stable since ES2019 — leaves the two in the order they arrived. Verified against the current code with the test file's criteria: Dee (6, 10, 5) and Eve (8, 8, 4) both total exactly 80; passing `[Dee, Eve]` ranks Dee first, passing `[Eve, Dee]` ranks Eve first. Two contestants with identical sheets behave the same way even when a tie-break criterion *is* supplied. Since step 10 has no caller yet, that input order would come from whatever order a Supabase query happens to return — which is not ordered today.

There is a fourth thing, and it is the awkward one. **Floating-point noise can decide a tie before any tie-break rule gets to.** The comparator tests `b.score - a.score`, so a difference of `1e-14` is a difference. Take criteria Talent 50/max 10, Poise 30/max 10, Q&A 20/max 3, and two contestants with one sheet each:

| Contestant | Talent | Poise | Q&A | Exact total | What the code computes |
|---|---|---|---|---|---|
| Ana | 9.8 | 9.2 | 3.0 | 96.6 | `96.60000000000001` |
| Ben | 9.9 | 9.7 | 2.7 | 96.6 | `96.6` |

Both are mathematically 96.6. Run `rankContestants` with `tieBreakerId: "talent"` and Ana takes rank 1 on a difference of `1.42e-14`, while the tie-break — which would have given it to Ben, on 9.9 against 9.8 — never runs, because the scores were not equal. Whether this matters depends on [ADR 0007](0007-results-precision-and-rounding.md): if ranking compares full-precision doubles, exact ties are rare enough that most of this ADR is theoretical; if ranking compares at display precision, ties become common and whatever is chosen here is what the organizer will see regularly. **Decide 0007 alongside this one.**

## Options

### 1. Leave it as it is: distinct ranks, order decided silently

Every contestant gets their own rank number. Where totals are equal, the optional tie-break criterion decides if step 10 passes one, and otherwise the order is whatever the query returned.

- **For:** no work at all, in the utilities or on the screen. There is always a clean 1, 2, 3 to read out, and no state the organizer has to resolve.
- **Against:** the screen shows two identical numbers with different ranks and no explanation, which an organizer will be asked about in front of an audience. The order is not reproducible — reload the screen, get a different query order, get a different winner — and nothing on the screen admits that a coin was flipped. This is the option to pick only if the owner judges exact ties too rare to design for, and that judgement depends on ADR 0007.

### 2. Shared rank, displayed as a tie

Equal totals share a rank: 1, 1, 3 (or 1, 1, 2 — say which). The screen marks it as a tie. No tie-break criterion.

- **For:** it prints the truth. Two contestants scored the same, so the results say so, and nothing invents a winner the scores do not support. It is also the least to explain to an organizer, and it is what most scoring sheets do.
- **Against:** it hands the organizer an unranked first place at the moment they need to announce one, with no help from the app. It needs a change to the `rank` numbering in `rankContestants`, which is a calculation-semantics change and so needs its own issue (`AGENTS.md`) — unless step 10 groups equal scores itself for display, which it can only do if it knows what "equal" means, i.e. after ADR 0007. Shared ranks also need a rule for what the next rank is.

### 3. Keep the optional tie-break criterion, and decide who configures it

Use the mechanism that already exists. The open part is where `tieBreakerId` comes from:

- **3a. The organizer picks a tie-break criterion per event.** Needs a new column — a nullable `tie_break_criterion_id` on `events`, or a flag on `criteria` — so it is a schema change and an "ask first" item under `AGENTS.md`. It is also the only variant where the rule is the organizer's own, declared before the event, which is what makes a tie-break defensible.
- **3b. A fixed convention, no configuration.** For example, the highest-weighted criterion, or the first criterion the organizer entered. No schema change and nothing new on screen. But a convention nobody chose is hard to defend to a contestant, and "first criterion entered" is an accident of data entry, not a judgement.
- **For:** a tie is resolved inside the app, so the organizer always has an order to announce; the sort already supports it, so there is no change to the utilities in either variant.
- **Against:** a single-criterion tie-break can still tie (identical sheets, or equal averages on that criterion), so this option does not remove the need for one of the others as a fallback — it reduces how often that fallback is reached. It also decides a placement on one criterion's raw average rather than on the weighted result, which is a real product choice and should be a deliberate one, not a side effect of a parameter that already existed. And under 3b nobody chose the rule, which is the weakest position to be in when someone asks why they came second.

### 4. An explicit unresolved-tie state the organizer settles outside the app

The screen shows the tie, names it unresolved, and asks the organizer to decide by whatever the event's own rules are — a head-to-head, a judges' conference, a coin toss. The app records nothing about the resolution.

- **For:** honest about where the authority actually sits. Real events usually have a tie-break rule of their own, and an app that silently applies a different one is worse than an app that says "these two are tied." No scoring rule to defend, and no schema change.
- **Against:** the ranking is then not a complete answer, and the organizer has to carry the result in their head or on paper. If they want the app to show the final placing, this option needs a manual override — and manual result overrides are explicitly out of Phase 1 scope (`docs/tabulator-plan.md` §3, `AGENTS.md`), so choosing this means accepting that the app's results screen stays incomplete for a tied event.

### A standing instruction that options 2 and 3a would amend

`AGENTS.md` § "Open decisions" item 5 says of the current mechanism: "The utility currently uses an optional criterion average as a secondary sort; **do not change that or extend it.**" Option 2 changes it — shared ranks alter `rankContestants`'s numbering — and option 3a extends it, by adding the configuration the parameter has never had. Either choice therefore also means updating that line in `AGENTS.md`, so the instruction matches the decision instead of forbidding it. Options 1, 3b and 4 leave it as it stands.

This is bookkeeping, not a reason to prefer an option. It is noted so the owner is not choosing something the repo's own rules still forbid. [ADR 0007](0007-results-precision-and-rounding.md) carries the same note for item 6, "keep full precision in calculations."

## Recommendation

**Option 2, with option 3a as the acceptable alternative.** The owner decides; this is the reasoning.

Option 2 is preferred because the results screen's job in Phase 1 is to report what the judges scored, and a shared rank is what they scored. Option 1's silent arbitrary order is the one outcome with no defence at all — it is the current behavior, and the only reason it has not caused a problem is that no screen shows it yet. If a tie needs breaking at a real event, the organizer is better served by being told clearly that there is one than by the app resolving it on a rule nobody chose.

Option 3a is reasonable, and the better choice if the owner wants ties resolved in-app: declared before the event, by the organizer, on a criterion they picked, it is defensible in a way 3b is not. Its cost is a schema change and an extra field on the event screen, and it still needs option 2's shared rank as the fallback for when the tie-break also ties. Choosing 3a is therefore really choosing "3a then 2."

Option 4 is option 2 plus a label, and worth folding into option 2's wording — say "tied" on the screen rather than claiming the app will resolve it — without building a separate state for it.

Whichever is chosen: **ties are only as common as ADR 0007 makes them.** Under full-precision ranking, the table above shows the app will usually find a difference of `1e-14` and quietly order the two, so option 2 would almost never trigger while the underlying problem stays. That is an argument for deciding 0007 first, or at least together.

## Decision

_Pending the owner's choice._

Choosing an option here does not accept [ADR 0005](0005-results-completeness.md) or [ADR 0007](0007-results-precision-and-rounding.md); step 10 needs all three.

## Consequences

To be recorded once the decision is made. This ADR changes no code, no SQL and no screens.
