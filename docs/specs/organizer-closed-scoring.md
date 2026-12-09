# Organizer-closed scoring

- **Status:** Built (BELL-20). Phase 1. The schema half is `supabase/migrations/0002_add_events_scoring_closed.sql`, the screens are `src/app/event/[id].tsx` and `src/app/judge/[contestantId].tsx`, and `supabase/tests/0002_scoring_closed.sql` proves the database rule. The close-confirmation step below was added afterwards (BELL-26): `src/lib/score-completeness.ts` counts what is scored and `src/components/close-scoring-confirmation.tsx` presents it. Neither screen has been walked on a device.
- **Date:** 2026-12-05
- **Decided by:** [ADR 0003 — score lifecycle](../decisions/0003-score-lifecycle.md)
- **Was blocked by:** [ADR 0001 — `supabase/migrations/0001_initial_schema.sql` structure](../decisions/0001-schema-file-rerunnability.md), now **Accepted**. That gate is cleared; this spec is ready to be built.

## Summary

The organizer can close scoring for an event, which ends the judging period for every judge at once, and can reopen it. While scoring is closed, judges cannot create or change scores, and the judge screen says so.

## Why it is Phase 1

[ADR 0003](../decisions/0003-score-lifecycle.md) settled the score lifecycle as autosave with no per-judge submit: a judge's score saves as they type it and stays editable. That leaves nothing to end the judging period, so a judge could change a score after the organizer announced a ranking. The event-level close is the piece that makes the numbers stop moving, and it is the only reason the organizer needs it in the basic workflow.

This supersedes one line of an earlier deferral. `docs/tabulator-plan.md` and `docs/roadmap.md` deferred event dates, statuses and rounds as "not present in the reviewed current workflow and not needed to complete the stated Phase 1 steps," to be revisited only if the owner identified a basic-workflow requirement. The owner has now identified exactly that, for closing scoring. Event dates, rounds and a general event lifecycle stay deferred.

## Behavior

### Closing and reopening

- The organizer — the event's owner — can close scoring for one event from that event's screen.
- The organizer can reopen scoring for the same event. Close is not one-way: a judge reporting a typo after the close is the ordinary case, not an exception, and a close with no undo would force the organizer to work around the app.
- Closing and reopening apply to the event as a whole. There is no per-judge close, and no per-judge submit (ADR 0003).
- Only the event's organizer can close or reopen it. A judge cannot.

### Confirming a close

Added after the rest of this spec was built, from the owner's answer to [ADR 0005](../decisions/0005-results-completeness.md): closing should be a verified act rather than a button (BELL-26).

- Closing prompts first. The organizer sees what is and is not scored before the close is written.
- Completeness is counted from **which `scores` rows exist**, never from score values. The minimum score is 0 ([ADR 0002](../decisions/0002-criterion-scale.md)), so a stored 0 is a real score and a contestant scored 0 throughout is fully scored.
- Expected sheets are **claimed judges only** (`judges.user_id is not null`) against contestants. A judge who was invited and never redeemed their code is reported as not joined, never as missing.
- A sheet counts only when it has a row for every criterion. A sheet missing one criterion is reported as missing, not as partly counted.
- The organizer can confirm from an incomplete state — completeness never blocks the close, because whether to stop waiting is their call. Cancelling writes nothing and leaves scoring open.
- Reopening does not prompt. It takes nothing away and is already reversible.
- If the check itself fails, the prompt says so and the organizer can still close. A network error is not a reason to trap the event open.

### While scoring is closed

- Judges cannot create a new score or change an existing one. This is enforced in the database, not only in the app.
- The judge scoresheet shows a clear read-only state — scoring for this event has closed — rather than accepting input that will be rejected. A rejected write must never look like a save, and must never fail silently.
- Existing scores stay readable. Closing stops writes; it does not hide or delete anything.
- The organizer can still read the event, its scores and its results.

### State to store

- One piece of state on `events` says whether scoring is open or closed. The spec does not dictate its shape: a boolean, a nullable `scoring_closed_at` timestamp, or a status enum would all satisfy this.
- A timestamp is worth preferring if it costs nothing, because it answers "when did judging end" as well as "is it closed", and it keeps the question of general event statuses out of Phase 1.
- Default: new events are open for scoring.

## Dependencies

These are what the implementation has to carry. Nothing here blocks it any longer.

1. **It needs a schema change.** The `events` table has only `id`, `name`, `room_code` and `created_at` (`supabase/migrations/0001_initial_schema.sql:4-9`), plus `owner_id` added later (`supabase/migrations/0001_initial_schema.sql:65`). There is no status or closed-at column, so closing needs new state on `events`.
2. **It needs an RLS change to be real.** The "Judges manage their own scores" policy (`supabase/migrations/0001_initial_schema.sql:272-294`) currently lets a judge write scores for their own event with no time or status condition at all. The closed state has to be part of that policy's `using` and `with check` conditions. If closing is enforced only in the app, a closed event is a suggestion rather than a rule — anyone with the judge's session can still write scores.
3. **Where both are written is settled.** [ADR 0001](../decisions/0001-schema-file-rerunnability.md) is **Accepted**: `supabase/schema.sql` moves to `supabase/migrations/0001_initial_schema.sql` unchanged, and every later change is a new numbered migration. So the column and the policy condition belong together in **one new numbered migration** — `NNNN_<short_snake_case_description>.sql`, continuing the sequence — and nothing is appended to the initial file. The column and the policy are one logical change and should not be split across two migrations. The move itself was separate build work and has been performed (BELL-13), so the next migration is `0002_...`.

No SQL is written here, by design. This spec describes what the schema and the policy must enforce; the statements belong with the implementation, in its own migration file.

## Acceptance criteria

Each box marked "database" was checked by running `supabase/tests/0002_scoring_closed.sql` against a throwaway Postgres; the rest by reading the code. Nothing here was checked on a device.

- [x] New events are open for scoring without the organizer doing anything. (database)
- [x] The event's organizer can close scoring for that event from the event screen, and the screen shows whether scoring is open or closed. (database, for who may close)
- [x] The organizer can reopen scoring for a closed event, and judges can write scores again afterwards. (database)
- [x] A judge cannot insert, update or delete a score for an event whose scoring is closed. This holds against the database directly, not only through the app's UI. (database)
- [x] A judge *can* write scores for an event whose scoring is open — the new condition does not break the existing flow. (database)
- [x] The judge scoresheet renders a read-only state, with an explicit message that scoring has closed, instead of editable inputs.
- [x] No write that the database rejects is presented to the judge as saved.
- [x] A judge can still read the scores they already entered for a closed event. (database)
- [x] One organizer closing their event has no effect on any other event, and no effect on a single judge in isolation. (database)
- [x] A judge cannot close or reopen scoring for an event. (database)
- [x] The schema change lands as one new numbered migration under [ADR 0001](../decisions/0001-schema-file-rerunnability.md), not as an addition to the initial schema file, and `docs/product.md` records the behavior once it works.

Added with the close-confirmation step (BELL-26). The completeness rule is covered by unit tests (`src/lib/score-completeness.test.ts`); the prompt itself was checked by reading the code.

- [x] Closing scoring presents a confirmation showing what is scored and what is missing, before the close is written.
- [x] Completeness is computed from row presence only, so a contestant scored 0 across the board reads as fully scored. (unit tests)
- [x] An unclaimed judge is not counted as missing, and a sheet missing one criterion is. (unit tests)
- [x] The organizer can proceed from an incomplete state, and cancelling writes nothing.

## Out of scope

- General event statuses — draft, published, archived and the like.
- Event dates, start and end times, or an automatic close by time.
- Rounds, advancement, or any multi-round lifecycle.
- A per-judge submit, lock or unlock. ADR 0003 rejected those.
- Deciding when results are complete, how ties resolve, or how results are rounded. Those are open questions 3, 4 and 5 in `docs/tabulator-plan.md` §10.
