# 0006. What does the organizer's results screen show when two contestants tie?

- **Status:** Accepted — option 3a, with option 2 as the fallback ("3a then 2")
- **Date:** 2026-12-06 (proposed), 2026-12-08 (accepted), 2026-12-10 (amended: the shared-rank numbering)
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

Equal totals share a rank: 1, 1, 3 (or 1, 1, 2 — say which). The screen marks it as a tie. No tie-break criterion. (The owner answered that sub-question on 2026-12-10; the Decision section below carries the answer.)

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

`AGENTS.md` § "Open decisions" item 5 says of the current mechanism: "The utility currently uses an optional criterion average as a secondary sort; **do not change that or extend it.**" Option 2 changes it — shared ranks alter `rankContestants`'s numbering — and option 3a extends it, by adding the configuration the parameter has never had. Either choice therefore also means updating that line in `AGENTS.md`, so the instruction matches the decision instead of forbidding it. Options 1 and 4 leave it as it stands. Whether 3b does is arguable: it adds no configuration, but it would still have step 10 start using a mechanism the instruction freezes.

This is bookkeeping, not a reason to prefer an option. It is noted so the owner is not choosing something the repo's own rules still forbid. [ADR 0007](0007-results-precision-and-rounding.md) carries the same note for item 6, "keep full precision in calculations."

## Recommendation

**Option 2, with option 3a as the acceptable alternative.** The owner decides; this is the reasoning.

Option 2 is preferred because the results screen's job in Phase 1 is to report what the judges scored, and a shared rank is what they scored. Option 1's silent arbitrary order is the one outcome with no defence at all — it is the current behavior, and the only reason it has not caused a problem is that no screen shows it yet. If a tie needs breaking at a real event, the organizer is better served by being told clearly that there is one than by the app resolving it on a rule nobody chose.

Option 3a is reasonable, and the better choice if the owner wants ties resolved in-app: declared before the event, by the organizer, on a criterion they picked, it is defensible in a way 3b is not. Its cost is a schema change and an extra field on the event screen, and it still needs option 2's shared rank as the fallback for when the tie-break also ties. Choosing 3a is therefore really choosing "3a then 2."

Option 4 is option 2 plus a label, and worth folding into option 2's wording — say "tied" on the screen rather than claiming the app will resolve it — without building a separate state for it.

Whichever is chosen: **ties are only as common as ADR 0007 makes them.** Under full-precision ranking, the table above shows the app will usually find a difference of `1e-14` and quietly order the two, so option 2 would almost never trigger while the underlying problem stays. That is an argument for deciding 0007 first, or at least together.

## Decision

**Option 3a, with option 2 as the fallback** — recorded as **"3a then 2"**, which is how the Recommendation above framed the choice. It is not 3a alone.

- **The organizer declares a tie-break criterion for the event**, before the event, on a criterion they picked.
- **Where that still ties, the contestants share a rank and the screen says *tied*.** Option 2 is not an alternative that was passed over; it is the second half of this decision, and it is what the screen shows whenever the tie-break criterion does not separate two contestants.
- **A shared rank is numbered densely: 1, 1, 2.** The next distinct total takes the immediately following number, so ranks stay consecutive and no place is ever skipped. Totals of 100, 95, 95, 90 rank as **1, 2, 2, 3** — not 1, 2, 2, 4. Option 2 asked which numbering to use and the question stayed open past the acceptance; the owner settled it on 2026-12-10, and the Consequences section records who decided it and why.

### The schema change is authorized

3a needs a column, which `AGENTS.md` makes an ask-first item. The owner has given that authorization, recorded here so the next reader does not have to find it in a chat log:

> The owner has authorized 3a's schema change: a nullable tie-break criterion reference on `events`.
>
> — recorded in BELL-23, the issue that set this ADR to Accepted

The authorization covers **this one column**. It is not a general licence to change the schema; every other schema change stays ask-first under `AGENTS.md`.

### The owner's reasoning, as recorded in BELL-23 and BELL-18

This is the product argument for 3a over 2, not a preference, so it is recorded rather than summarized away: **this app assumes human intervention.** The organizer reopening scoring and letting judges revise is a legitimate tie-break path, and whether a contest tolerates a tie at all is the contest's own rule rather than the app's.

**That path already exists.** [ADR 0003](0003-score-lifecycle.md) made scores editable with no submit step, and PR #16 made the organizer's close reversible. So this ADR decides only **what the results screen shows**. It does not need to build a correction mechanism, and none is in scope.

### Not adopted

A remark of the owner's implies a per-event *ties allowed* flag:

> depending on if a contest allows tied, it will retain the ranking
>
> — the owner, quoted in BELL-18's *Owner's answers, recorded* comment of 2026-12-07, which is also where the inference below is drawn from

**That is a second schema field and is not adopted here.** The same comment records that it was raised with him separately; if he wants it, it rides along with 3a's column or waits. Nothing in this ADR depends on it either way — the decision above is complete without it.

[ADR 0005](0005-results-completeness.md) and [ADR 0007](0007-results-precision-and-rounding.md) are Accepted alongside this one. Step 10 needed all three, and this one depends on 0007's part B: ranking compares at four decimal places, so ties are real and visible rather than hidden behind `1e-14`.

## Consequences

This ADR changed no code, no SQL and no screens itself. Everything below is follow-on work, each piece its own issue, and **all of it has since shipped**: the schema change in PR #19 (BELL-24), the shared-rank fallback in PR #22 (BELL-25), and feeding the declared criterion into a ranking (BELL-37). Each item below says where it stands.

### Done: the schema change (BELL-24)

- **A nullable tie-break criterion reference on `events`** — **done**, as `supabase/migrations/0003_add_events_tie_break_criterion.sql`, shipped in PR #19. Nothing was appended to an existing migration — [ADR 0001](0001-schema-file-rerunnability.md) settled that — so `0001_initial_schema.sql`, `0002_add_events_scoring_closed.sql` and this one are all merged as their own numbered files. The column is nullable because an event without a declared tie-break criterion is normal, and that event falls straight through to the shared-rank fallback.

### Done: the shared-rank fallback (BELL-25)

- **`rankContestants` no longer numbers every contestant distinctly** — **done** in PR #22. It previously ended on `ranked.map((item, index) => ({ ...item, rank: index + 1 }))`, so two contestants on the same total took ranks 1 and 2. Numbering now runs through `numberDensely` (`src/tabulation/weighted.ts:79-98`): contestants that `nothingSeparates` (`:102-107`) cannot tell apart share a rank, and each is marked `tied` (`:8`) so a caller can distinguish a shared rank from a distinct one without comparing scores itself. Being a change to calculation semantics, it took its own issue and shipped with tests (`AGENTS.md`). The alternative noted in option 2 — step 10 grouping equal scores for display without touching the utility — was not taken; the utility does it.
- **The rank after a shared rank is the immediately following number — dense ranking, 1, 1, 2.** Option 2 asked whether it should be 1, 1, 3 or 1, 1, 2 and the question was still open when this ADR was accepted. It is now settled: the **project owner** chose it in chat on **2026-12-10**, with the two put to him as option A (1, 1, 3, standard competition ranking) and option B (1, 1, 2, dense ranking). He chose **option B**.
  - **His reasoning, recorded because it is the product argument and not a preference:** every place from first down is always filled, so an organizer announcing results never has to explain a missing second place. Standard competition ranking leaves gaps — two contestants tied for first and the next one is third — and that gap is something the organizer has to explain in front of an audience, for no gain on screen.
  - **Worked example:** totals of 100, 95, 95, 90 rank as **1, 2, 2, 3**. Under the rejected option A they would have been 1, 2, 2, 4.
  - The issue that built the fallback **implemented this rule rather than deciding it** (BELL-25). What counts as equal in the first place is [ADR 0007](0007-results-precision-and-rounding.md) part B: totals are compared at four decimal places.

### Done: feeding the criterion in (BELL-37)

- **Step 10 passes the event's declared criterion as `rankContestants`'s existing `tieBreakerId`** — **done**. The parameter and its `criterionAverage` sort already existed and the column already existed; what was missing was the join between them, and it is now `src/lib/results.ts`: `EventResultsInput` carries the event's `TieBreak` reading, and `eventResults` passes the declared criterion id to `rankContestants`. The results screen selects `tie_break_criterion_id` with the rest of the event row and reads it through `src/lib/tie-break.ts`, so an event that has not loaded stays "unknown" rather than being ranked as "no tie-break declared". As promised, this part changed nothing in the utilities: `src/tabulation/` is untouched.

### Accepted costs

- A tie-break on one criterion's **plain average** decides a placement, not on the weighted result. That is deliberate, and it is what the existing parameter does.
- **A single-criterion tie-break can still tie** — identical sheets, or equal averages on that criterion — which is exactly why option 2 is the fallback rather than a discarded option.
- The event screen gained a field for declaring the criterion — **done** in PR #19 (BELL-24), on the organizer's event screen (`src/app/event/[id].tsx`).

### Documentation this decision changes

- `AGENTS.md` § "Open decisions" item 5 said of the existing mechanism "do not change that or extend it." 3a extends it and the option 2 fallback changes it, so that line was amended in the same PR as this acceptance.
- `docs/tabulator-plan.md` §10 question 4 moved from open to settled.
- The 2026-12-10 amendment above carried the dense-ranking answer into the same two files — `AGENTS.md` item 5 no longer calls the numbering undecided, and `docs/tabulator-plan.md`'s ADR 0006 entry names it — and, at the owner's request, into `docs/roadmap.md`'s tie-behavior summary.
