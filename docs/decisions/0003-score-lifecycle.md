# 0003. Score lifecycle: autosave, always editable, with organizer-closed scoring

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** project owner
- **Relates to:** BELL-11; open question 2 in `docs/tabulator-plan.md` §10; Phase 1 step 9 (judge scoresheet); [the organizer-closed scoring spec](../specs/organizer-closed-scoring.md)

## Context

Phase 1 step 9 is the judge scoresheet. Its database half already exists — the `scores` table, and the "Judges manage their own scores" policy at `supabase/migrations/0001_initial_schema.sql:272-294`, which lets a judge insert, update and delete scores for contestants and criteria in their own event. That policy carries no draft/submitted distinction and no time or status condition. The screen half does not exist yet; `src/app/judge.tsx:51-53` still tells the judge "Your scoresheet comes in the next step."

So the lifecycle has to be settled before the screen is written. Does a judge keep a draft and then submit it? Can a submitted sheet still be changed? What ends the judging period, and who ends it?

The setting matters for the answer. Judging happens live, on a phone, often with the contestant performing in front of the judge. Judges mistype, revise a score part-way through a performance, and get interrupted. A rule that can lose entered scores, or that makes a judge find the organizer to unlock a sheet mid-event, costs time at the worst possible moment. On the other side, an event needs a point after which the numbers stop moving, or the organizer can never say that results are final.

## Options

### 1. Autosave, always editable, plus an organizer close for the whole event

Each score is written as the judge enters it. No save button, no submit. The organizer ends the judging period for everyone at once.

- **For:** nothing is lost to an interruption or a closed app; a judge fixes their own typo without involving the organizer; there is still a single, clear end to judging, controlled by the person who actually knows the event is over.
- **Against:** needs new event state and a matching database rule (see the spec); there is no per-judge signal of "I am finished", so the organizer cannot see who is done except by looking at which scores exist; and with no submit step, an absent score and a zero score look the same in the data (see ADR 0002).

### 2. Per-judge draft and submit, locked after submit

A judge edits freely, then submits; the sheet becomes read-only.

- **For:** an explicit "I am finished" per judge, which makes completeness easy to report; a judge cannot change a score after seeing someone else's result.
- **Against:** the lock is the problem. A judge who submits with a typo is stuck and has to be unlocked by someone, which option 3 then has to solve. It also needs a draft state to be stored and distinguished, which is more schema and more screen states than option 1, for a signal the organizer can approximate from the scores themselves.

### 3. Per-judge submit with an organizer unlock

Option 2, plus the organizer can reopen one judge's sheet.

- **For:** keeps the explicit per-judge finish signal and fixes the typo trap.
- **Against:** the most moving parts of any option — submit, lock, unlock, and the per-judge states on both screens — and it puts the organizer in the loop for every correction, at a live event, which is the cost option 1 exists to avoid.

### 4. Autosave with no close at all

Option 1 without the event-level close; judging simply stops when the organizer stops asking for scores.

- **For:** the least work; no schema change at all.
- **Against:** no point at which the numbers are fixed. A judge can change a score after the organizer has read out the ranking, and the organizer has nothing to point at to say results are final.

## Decision

**Option 1.** The owner chose autosave with no submit step, together with an organizer-controlled close for the whole event:

- A judge's score is saved as they enter it. There is no save button and no submit step.
- A judge can change any score they have entered for as long as scoring is open.
- The organizer can close scoring for the event, which ends the judging period for every judge at once.
- Closing is a property of the event, not of a judge. There is no per-judge submit and no per-judge lock.

Options 2 and 3 were rejected because a per-judge lock costs a live-event interruption for every correction, and the finish signal it buys can be approximated from the scores that exist. Option 4 was rejected because an event needs a defined end to judging.

## Consequences

1. **The judge scoresheet (step 9) writes on change, not on submit.** It needs no draft state and no submit button, but it does need to show saving and failure honestly — a judge must never be left believing a score was stored when the write failed.
2. **Closing scoring is new Phase 1 work.** It is specified in [`docs/specs/organizer-closed-scoring.md`](../specs/organizer-closed-scoring.md), and it needs both a new column on `events` and a condition added to the "Judges manage their own scores" policy. Enforced only in the app, a closed event would be a suggestion rather than a rule.
3. **That schema change was gated on [ADR 0001](0001-schema-file-rerunnability.md); the gate is now cleared.** ADR 0001 is Accepted, so the new column and the policy condition land together in one new numbered migration under `supabase/migrations/`, not as an addition to the initial schema file.
4. **The judge screen needs a read-only state.** Once scoring is closed, the database will reject writes. The screen has to show that scoring has closed rather than fail silently or retry.
5. **"Not scored yet" has no marker of its own.** With no submit step, nothing in the data distinguishes a judge who has finished from one who has not started. `judgeTotal` in `src/tabulation/weighted.ts:17` reads `scores[c.id] ?? 0`, so a missing score contributes zero. [ADR 0002](0002-criterion-scale.md) then set the minimum score at 0, so a zero cannot be read as "not scored" either: presence has to come from which `scores` rows exist.
6. **Open question 3 in `docs/tabulator-plan.md` §10 — when results are complete — gets no easier from this decision.** With no per-judge submit, completeness has to be defined in terms of which scores exist, or in terms of the event being closed. It stays open.
7. **This ADR changes no code and no SQL.** Implementing it is Phase 1 step 9 plus the closed-scoring spec.
