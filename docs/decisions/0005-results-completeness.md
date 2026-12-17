# 0005. When are results complete, and what do missing or partial scores do to a ranking?

- **Status:** Accepted — option 4, with sub-question (b), counting claimed judges only
- **Date:** 2026-12-06 (proposed), 2026-12-08 (accepted)
- **Deciders:** project owner
- **Relates to:** BELL-18; open question 3 in `docs/tabulator-plan.md` §10; Phase 1 step 10 (organizer results and ranking); [ADR 0002](0002-criterion-scale.md) and [ADR 0003](0003-score-lifecycle.md), whose accepted costs create this question; [the organizer-closed scoring spec](../specs/organizer-closed-scoring.md), which option 3 below would lean on; [ADR 0006](0006-tie-behavior.md) and [ADR 0007](0007-results-precision-and-rounding.md), the other two questions step 10 needs

## Context

Phase 1 step 10 is the organizer's results and ranking screen. Before it can print a ranking it has to know whether that ranking is finished, and what to do about a contestant some judges have not scored yet. Those are the same question asked twice.

### Constraint on every option

**Completeness must be decided from which `scores` rows exist, never by looking at score values.** This is not a preference and it is not up for choice here — it follows from two Accepted ADRs:

- [ADR 0002](0002-criterion-scale.md) set the minimum score at **0**, so a stored `0` is a real score. It cannot be read as "not scored."
- [ADR 0003](0003-score-lifecycle.md) chose autosave with **no per-judge submit**, so there is no "I am finished" flag to read instead.

The database does keep the distinction. `scores` holds one row per judge, contestant and criterion, unique on that triple (`supabase/migrations/0001_initial_schema.sql:51-58`), so a score nobody entered has **no row at all**. The scoresheet keeps that honest in both directions: it upserts a row when the judge types a value and **deletes** the row when the judge clears the field (`src/app/judge/[contestantId].tsx:73-89`). Row presence therefore tracks what a judge has actually entered, live.

Every option below is a different rule applied to those row counts. No option may inspect values.

### What the code does today

There is no results screen. Nothing in `src/app` calls the tabulation utilities — `rankContestants` has no caller outside its tests — so none of this is visible to anyone yet. What exists is calculation behavior in `src/tabulation/weighted.ts`:

1. `contestantScore` returns `null` when a contestant has **no sheets at all** (`src/tabulation/weighted.ts:28-30`), and `rankContestants` drops those contestants from the ranking entirely (`src/tabulation/weighted.ts:48`).
2. For every contestant who has at least one sheet, the total is the plain average of **the sheets it was handed**, divided by how many there were (`src/tabulation/weighted.ts:31-35`). It has no idea how many judges the event has.
3. A **partial** sheet is scored as if the unentered criteria were zeros. `judgeTotal` reads `scores[c.id] ?? 0` (`src/tabulation/weighted.ts:17`), so a judge who entered Talent and nothing else produces a low total rather than an incomplete one — and because that low total is then averaged in, a partial sheet actively drags its contestant down. With criteria Talent 50/max 10, Poise 30/max 10, Q&A 20/max 5: one complete sheet of 10, 10, 5 gives **100**; add a second sheet holding only Talent 10 and the contestant scores **75**.

That is arithmetic, not policy. It has never been an event rule, and whichever option is chosen, the decision is about **which sheets step 10 hands to the utilities and what it prints alongside them** — not about changing the utilities. Changing their semantics needs an issue that asks for it (`AGENTS.md`).

One more thing the schema does not give you: there is no notion of an **active** judge. `judges` has `name`, `join_code` and a nullable `user_id` (`supabase/migrations/0001_initial_schema.sql:40-44,153-155`); `user_id` stays null until the judge redeems their code through `claim_judge`. So "every judge" can mean every invited row, or only the ones that have been claimed. Any option that counts expected rows has to pick one, and there is no flag for a judge who was invited and never showed up.

## Options

### 1. Calculate from the rows that exist, and label the ranking provisional

Rank whoever has scores, exactly as the utilities do now, and show the organizer how far along scoring is — expected rows versus present rows, per contestant and per judge. The screen says "provisional" until the count is full.

- **For:** the organizer sees a live ranking from the first score entered, which is what is actually useful during an event. No schema change, no change to the utilities, and the completeness count is a pure row count, so the constraint above is satisfied cheaply. It also degrades honestly when a judge's phone dies mid-event: there is still a ranking, marked as incomplete.
- **Against:** a provisional ranking is a ranking, and it will be read out. The partial-sheet behavior above makes it actively misleading: a contestant two judges have scored can sit above one whom three judges scored well, purely because the third sheet is half-entered and the unentered half counted as zero. A label does not fix that; the organizer would have to understand the arithmetic to distrust the order. If this option is chosen, say explicitly whether partial sheets are averaged in as-is (today's behavior) or held back — see the sub-question below.

### 2. Require the full grid before showing any ranking

No ranking at all until every expected `scores` row exists: judges × contestants × criteria. Until then the screen shows progress only — who is missing what.

- **For:** the ranking is never wrong, and never provisional. Every contestant is compared on the same number of sheets, so the dilution problem in option 1 cannot arise. "Missing" is a row count, so it fits the constraint cleanly, and the progress view is useful on its own — it tells the organizer which judge to go chase.
- **Against:** one judge who leaves, loses their phone, or deliberately skips a contestant blocks the whole result, at the moment the organizer most needs a number. It also forces the "active judge" definition to be decided now: if invited-but-never-claimed judges count toward the expected total, an event where the organizer added a spare judge row can never complete. Mitigating that means either a way to remove or deactivate a judge — a schema change and an "ask first" item under `AGENTS.md` — or a rule that only claimed judges count, which lets a judge who claimed their code and then vanished block the event anyway.

### 3. Tie completeness to organizer-closed scoring, not to row counts

Results are **provisional while scoring is open and final once the organizer closes it**, whatever rows exist. Closing is already specified and already Phase 1 ([the organizer-closed scoring spec](../specs/organizer-closed-scoring.md), decided by [ADR 0003](0003-score-lifecycle.md)).

- **For:** the judgement is made by the person who knows whether the event is over, instead of by an arithmetic rule that cannot tell "the fourth judge is still typing" from "the fourth judge went home." It needs nothing new — the close already has to exist for Phase 1 — and it means a missing judge never blocks a result, because the organizer decides when to stop waiting. It also gives "final" a meaning the organizer can point at.
- **Against:** "final" then says nothing about whether the scores are complete. An organizer who closes early gets a final ranking computed from half the sheets, with the partial-sheet dilution baked in and no warning. It answers "when do results count" and leaves "what do missing scores do to the ranking" entirely unanswered — so on its own it is half an answer, and the sub-question below has to be decided regardless.

### 4. Organizer closes for final; row counts drive what is shown

Option 3 for the word *final*, option 1's row counting for everything the organizer reads: the screen shows the provisional ranking with a completeness count at all times, and the organizer's close is what marks it final. If the organizer closes while rows are missing, the results screen says so and keeps saying so.

- **For:** each half does the job it is good at. The close gives a defined end that no missing judge can block; the row count gives the organizer the information needed to decide whether closing now is sensible. Nothing is hidden and nothing blocks.
- **Against:** the most to build of any option — a progress view and a close state and the interaction between them — and two things on screen that can disagree ("final" next to "4 of 5 judges"), which needs wording care so the organizer is not left guessing which one to trust. It still does not decide the sub-question.

### Sub-question, which every option above leaves open: what does a *partial* sheet count as?

Options 1, 3 and 4 all have to answer this; option 2 removes it by refusing to rank until no sheet is partial.

- **a. Average it in as-is** — today's arithmetic. Cheapest, and wrong in a specific way: unentered criteria count as zeros, so a half-filled sheet penalizes its contestant. No change to any code.
- **b. Hold partial sheets out of the average** — a sheet counts only when it has a row for every criterion; incomplete sheets are excluded and reported as missing. The contestant is then compared on complete sheets only, which is sound. Cost: step 10 filters before calling `contestantScore`, and a contestant whose every sheet is partial has no sheets, so they vanish from the ranking the way an unscored contestant does today — which has to be shown as "not scored yet", never as last place.
- **c. Score partial sheets on the criteria that were entered** — reweight to the criteria present. This changes what a weighted total means, needs a change to the tabulation utilities and its own issue (`AGENTS.md`), and it makes a contestant's score depend on which criteria happened to be filled in. Listed for completeness; it is the most work and the least explainable.

## Recommendation

**Option 4, with sub-question (b).** The owner decides; this is the reasoning.

Option 4 is preferred because it is the only one that gets both halves right without a blocking failure mode. The close already exists in Phase 1, so using it for "final" costs nothing new, and it puts the judgement with the organizer rather than with a row count that cannot distinguish a slow judge from an absent one. The completeness count is cheap — it is a count of rows against judges × contestants × criteria — and it is what makes closing an informed act rather than a guess.

Sub-question (b) matters more than the choice between options 1, 3 and 4. Today's behavior silently turns an unfinished sheet into a bad sheet, and no label anywhere on the screen prevents an organizer from reading out an order that was produced that way. Excluding partial sheets costs a filter in step 10 and no change to the utilities, and it makes the thing the organizer sees true: these are the complete sheets, and this is who is still missing.

Option 2 is the honest choice if the owner would rather have no answer than a provisional one, and its progress view is worth building in any case. It is not recommended only because a single absent judge takes the whole event's results down, and the schema has no way to mark a judge as not coming.

For the "active judge" definition, **counting only claimed judges** (`judges.user_id is not null`) toward the expected total is preferred, because it needs no schema change and an invited judge who never redeemed their code is exactly the case that should not block anything. Counting every invited row is the alternative, and it is the stricter reading of "every judge" — it just means a spare judge row can keep an event from ever completing. This matters for options 2 and 4; under option 4 it only affects the displayed count, not whether a result appears.

## Decision

**Option 4, with sub-question (b), counting claimed judges only.**

- **The organizer's close marks results *final*.** Nothing else does, and no row count does.
- **Row counts drive what is displayed, at all times** — expected rows against present rows, per contestant and per judge — whether scoring is open or closed. If the organizer closes while rows are missing, the results screen says so and keeps saying so.
- **A sheet counts only when it has a row for every criterion.** Partial sheets are **held out of the average** and **reported as missing**. No contestant's total is diluted by unentered criteria counted as zeros.
- **"Every judge" means claimed judges only** — `judges.user_id is not null`. A judge who was invited and never redeemed their code is not part of the expected total.

The owner confirmed the reading that option 4 is a blend: option 3 for the word *final*, option 1's row counting for everything the organizer reads.

[ADR 0006](0006-tie-behavior.md) and [ADR 0007](0007-results-precision-and-rounding.md) are Accepted alongside this one. Step 10 needed all three.

## Consequences

This ADR changes no code, no SQL and no screens. Everything below is follow-on work, and **none of it is done here**.

### What step 10 must do (Phase 1 step 10, BELL-21)

- **Filter partial sheets in the caller, before calling `contestantScore`.** A sheet is complete when it has one `scores` row per criterion for that judge and contestant. This is a filter in step 10, not a change to `src/tabulation/weighted.ts` — the utilities keep averaging whatever sheets they are handed, so the constraint in `AGENTS.md` against changing calculation semantics is untouched.
- **Count completeness as rows, never values.** Expected rows are claimed judges × contestants × criteria; present rows are the `scores` rows that exist. No option here inspects a score value.
- **Show a contestant with no complete sheet as "not scored yet", never as last place.** Under (b) such a contestant has no sheets to average, so `contestantScore` returns `null` and `rankContestants` drops them — the same path an unscored contestant takes today. The screen has to label that, not rank it.
- **Word "final" and the completeness count so they cannot be read as contradicting each other.** Option 4's accepted cost is that both appear on screen at once ("final" next to "4 of 5 judges").

### Its own issue, which follows from this decision and is not part of step 10

- **A close-confirmation step.** Closing should *prompt*, surfacing what is missing before the close takes effect, so closing is a verified act rather than a button. This is the owner's addition in answering this ADR; it goes beyond every option written up above. It is **not** in [the organizer-closed scoring spec](../specs/organizer-closed-scoring.md) and was **deliberately not folded into PR #16**, which was mid-review against that spec. It needs its own issue.

### Settled elsewhere, not here

- **How an order the printed totals do not explain is explained** — see [ADR 0007](0007-results-precision-and-rounding.md). Not an option in any ADR. It was settled on 2026-12-16: it is **out of step 10's scope**, it is its own issue, BELL-31, and what it shows is **the gap between the two contestants** rather than the breakdown view that issue first described. The two display questions about the gap — what precision it prints at, and when it is shown — were accepted on 2026-12-17 and are recorded in ADR 0007; nothing about the gap is open. None of this touches completeness; a contestant with no complete sheet is outside the ranking entirely, so no gap is shown against one.

### Documentation this decision changes

- `AGENTS.md` § "Open decisions" items 3 and 4 move from open to settled.
- `docs/tabulator-plan.md` §10 question 3 moves from open to settled.
