# Sumada product definition

The current product scope and decision record are maintained in [the Tabulator plan](tabulator-plan.md). This page is a concise, code-backed summary of the product and implementation state.

## Purpose

Sumada is a mobile-first app for organizing judged events and tabulating weighted scores. An organizer prepares an event and its judging inputs; judges join the event and score contestants; the organizer reviews the resulting rankings.

The immediate goal is a basic, working online Phase 1. Offline sync and broader roadmap capabilities come later, after the basic workflow is proven.

## Users and workflow

- **Organizer:** creates an event, configures criteria, contestants, and judge invitations, closes scoring for the event when judging is over — and can reopen it ([spec](specs/organizer-closed-scoring.md)) — then reviews results.
- **Judge:** joins an event with their personal join code and scores contestants. Scoring is autosave with no submit step ([ADR 0003](decisions/0003-score-lifecycle.md)).

The organizer results screen is still being built. Do not describe the complete workflow as implemented until that screen and its data flow are in place.

## Current implementation

Repository evidence:

- Expo / React Native app using Expo Router.
- Supabase authentication and event-related data access.
- Organizer event listing and creation.
- Event screen UI and Supabase calls for criteria, contestants, judges, and judge join codes.
- Judge code joining, after which the judge screen lists the contestants of their event, read from Supabase.
- A judge scoresheet per contestant (`src/app/judge/[contestantId].tsx`): it lists the event's criteria with their weight and maximum, loads the judge's existing scores, and writes each score to Supabase as it is entered — upserting on the judge, contestant and criterion triple, deleting the row when a box is cleared, and telling the judge when input is rejected or a write fails. Input validation is a pure function in `src/lib/score-input.ts`, with tests.
- Organizer-closed scoring. The event screen shows whether scoring is open or closed and closes or reopens it (`src/app/event/[id].tsx`), writing `events.scoring_closed_at` — null while judging is open, the close time once it has ended. The rule is enforced in the database, not only in the app: `supabase/migrations/0002_add_events_scoring_closed.sql` replaces the single "Judges manage their own scores" policy with an unconditioned read policy plus insert, update and delete policies that each require the event to be open, so a closed event's scores stay readable but cannot be changed by anyone holding a judge's session. Only the event's owner can close or reopen, through the existing "Organizers manage their own events" policy. The judge scoresheet reads the close state before offering any input and renders a read-only state when scoring has closed; `src/lib/scoring-window.ts` holds that open/closed/unknown decision as a pure function, with tests. `supabase/tests/0002_scoring_closed.sql` proves the policies against a throwaway Postgres.
- A close-confirmation step. Closing prompts first: the organizer sees how many scoresheets are complete, which judges are still scoring and which contestants are not fully scored, and confirms before anything is written (`src/components/close-scoring-confirmation.tsx`). Completeness is a pure function of which `scores` rows exist — never of score values — counting claimed judges only and treating a sheet missing one criterion as missing (`src/lib/score-completeness.ts`, with tests, [ADR 0005](decisions/0005-results-completeness.md)). Closing from an incomplete state stays possible; cancelling writes nothing; reopening does not prompt.
- A per-event tie-break criterion. The organizer picks one of their event's own criteria, or no tie-break, from the event screen (`src/app/event/[id].tsx`), writing `events.tie_break_criterion_id` — null while nothing is declared, which is where every event starts. `supabase/migrations/0003_add_events_tie_break_criterion.sql` adds the column as a composite foreign key to `criteria (event_id, id)`, so the database refuses a criterion belonging to another event; deleting the declared criterion clears the declaration. Only the event's owner can set or clear it, through the existing "Organizers manage their own events" policy, and `supabase/tests/0003_tie_break_criterion.sql` proves both rules against a throwaway Postgres. `src/lib/tie-break.ts` holds the declared/unset/unknown reading of the column as a pure function, with tests. Nothing reads the column for a ranking yet.
- Pure TypeScript weighted score, contestant average, and ranking utilities, with tests.
- `expo-sqlite` initializes local tables, including a scores table. The schema alone does not establish a working score-entry flow or offline synchronization.

Phase 1 progress:

- **Steps 1–8 are complete, verified by code inspection.** They were checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history: the sign-in screen, the auth gate and route guards, event creation and listing, the event screen with criteria weight capping and contestants, per-judge join codes with collision retry, the `claim_judge` flow, the row-level security policies, and the Expo SDK 58 upgrade. Nobody ran the app, walked the screens on a device, or ran the test suite as part of those checks, so nothing here is verified at runtime.
- **Step 9, the judge scoresheet, is done in code.** Its database policy portion is done (`supabase/migrations/0001_initial_schema.sql:272-294`), a joined judge sees the contestants of their event (`src/app/judge.tsx`), and tapping one opens a scoresheet that validates and autosaves a score per criterion (`src/app/judge/[contestantId].tsx`). The lint, typecheck and test suites pass; nobody has walked the screen on a device yet.
- **Organizer-closed scoring is done in code** ([spec](specs/organizer-closed-scoring.md)): the column and the policies are in `supabase/migrations/0002_add_events_scoring_closed.sql`, the organizer's control is on the event screen, the close prompts with what is and is not scored first, and the judge scoresheet has a read-only state. The database rule is verified by `supabase/tests/0002_scoring_closed.sql`, run against a throwaway Postgres; nobody has walked either screen on a device yet.
- **Step 10, organizer results and ranking, is the final Phase 1 step** and has not started.

## Persistence direction

Use SQLite through `expo-sqlite` for local persistence. Supabase remains the current backend. Drizzle was an earlier recommendation in the attached planning document and is not part of the chosen architecture. Offline synchronization is later-phase work, not a requirement for the basic Phase 1 workflow.

## Product rules to confirm during Phase 1

### Agreed scoring rules

These are decided by the owner and recorded as ADRs. All four are now honored by the code: the scale and the autosave lifecycle by the judge scoresheet, and the close by the event screen and the scores policies.

- **A score runs from 0 to the criterion's maximum, with one decimal place.** Each criterion carries its own maximum, set by the organizer. A judge may enter one decimal place — `8.5` — and decimals are optional, so `8` is valid too. Two or more decimal places are not part of the scale ([ADR 0002](decisions/0002-criterion-scale.md)).
- **A score of 0 is legal, so a zero is not a marker for "not scored."** Because the minimum is 0, a deliberate zero and an unentered score contribute the same amount to a weighted total. The distinction lives in the `scores` rows — an unentered score has no row — so code that loads scores for tabulation must keep row presence rather than filling absent criteria with 0 ([ADR 0002](decisions/0002-criterion-scale.md)).
- **Scores autosave; there is no submit step.** A score is stored as the judge enters it, and the judge can change it freely while scoring is open. There is no draft state, no per-judge submit, and no per-judge lock ([ADR 0003](decisions/0003-score-lifecycle.md)).
- **The organizer closes scoring for the whole event**, which ends the judging period for every judge at once, and can reopen it. Closing is a property of the event, not of a judge, and it stops writes without hiding what is already stored: a judge can still read their scores for a closed event ([ADR 0003](decisions/0003-score-lifecycle.md), [spec](specs/organizer-closed-scoring.md)).

### Settled rules the code does not implement yet

Every product rule the scoring flow waited on is now decided. The repository provides some starting behavior, but it does not yet implement all of them:

- Criteria currently expose a weight and maximum score in the event UI. The agreed scale is enforced in the app, at the one place scores are written (`src/lib/score-input.ts`, used by the judge scoresheet), but not in the database: `scores.score` is still an unconstrained `numeric` (`supabase/migrations/0001_initial_schema.sql:51-58`), so a client that bypassed the screen could store any value. The event UI only requires a criterion maximum above 0.
- The ranking utility averages the sheets it receives, skips contestants with no sheets, and supports an optional criterion tie-breaker. Results completeness is now decided — the organizer's close marks results final, row counts drive what is displayed, and partial sheets are held out of the average ([ADR 0005](decisions/0005-results-completeness.md), **Accepted**). The row counting exists for the close confirmation only (`src/lib/score-completeness.ts`); **nothing implements it for results**, which have no screen yet. The utility still averages whatever sheets it is handed and still treats an absent criterion as 0 inside a sheet it was given, so the filter that keeps partial sheets out has to come from the caller.
- Tie behavior and display rounding are decided ([ADR 0006](decisions/0006-tie-behavior.md) and [ADR 0007](decisions/0007-results-precision-and-rounding.md), both **Accepted**). The ranking half of both is now built: `rankContestants` compares totals at four decimal places, applies the tie-break criterion where they are equal at that precision, and gives contestants it still cannot separate a shared rank numbered densely (1, 2, 2, 3), marking each tied result with a `tied` flag. What is still missing is everything around it: `tieBreakerId` is a parameter that no caller passes, nothing reads the stored `events.tie_break_criterion_id`, and nothing rounds a result for display — there is no results screen to do either. Those are follow-on work named in the ADRs' Consequences. When display rounding is built, the rule is **the same everywhere a number appears**: two decimal places on every result number the organizer sees, not the contestant's total alone (owner, 2026-12-16). A **breakdown view** explaining an order the printed totals do not is **not part of the results screen** — it is its own issue, BELL-31, to be designed once that screen exists.

Use the current code as evidence for existing behavior. Record any agreed policy here when it is decided; do not infer it from the old plan alone.
