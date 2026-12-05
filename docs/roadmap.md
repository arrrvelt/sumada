# Sumada roadmap

The [Tabulator plan](tabulator-plan.md) is the primary reference for product scope, architecture direction, and decisions. This page summarizes phases and progress.

This roadmap reflects the owner's latest clarification and the current repository. The attached tabulator plan is background material; its full MVP scope is not the immediate goal. Build and prove the basic workflow first, then pursue the broader roadmap.

## Phase 1 — Basic online event workflow

**Goal:** finish the core event workflow in the current app.

**Progress:**

- Steps 1–8 complete, including the Expo SDK 58 upgrade and SQL policy review. **Verified by code inspection** — checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history.
- Step 9, judge scoresheet, incomplete. Its database policy portion is done (`supabase/schema.sql:272-294`); no scoresheet screen exists yet (`src/app/judge.tsx:51-53` is the placeholder).
- Step 10, organizer results and ranking, is the final Phase 1 step and has not started.
- Organizer-closed scoring, added by the owner as a basic-workflow requirement, is specified and not started ([spec](specs/organizer-closed-scoring.md)).

The steps 1–8 check was code inspection only: nobody ran the app, walked the screens on a device, or ran the test suite. Confirm the flows against working app behavior before treating Phase 1 as proven.

## Later phases

- Offline score storage and synchronization, plus pre-launch hardening, are scheduled after Phase 1.
- The attached plan's local-network/hotspot mode, multiple rounds, alternative scoring formats, PDF exports, projector/leaderboard view, organizations, billing, and localization remain roadmap candidates. They are not Phase 1 tasks and should be reconsidered after the basic workflow is proven.

## Decisions still needed for the basic workflow

These are the details behind the earlier request for owner input; they are narrower than the initial list:

- **Results completeness:** decide whether rankings use available scores or wait for all active judges and contestants, and when the organizer may treat results as final. Current utility behavior averages the sheets supplied, so that behavior alone should not be mistaken for an event policy. With no per-judge submit (ADR 0003), nothing in the data marks a judge as finished.
- **Tie behavior and display rounding** on the results screen.

Decided since:

- **Scoring lifecycle:** settled — autosave, no submit step, judges may revise while scoring is open, and the organizer closes scoring for the event ([ADR 0003](decisions/0003-score-lifecycle.md), [spec](specs/organizer-closed-scoring.md)).
- **Criterion scale:** the owner has chosen decimal scores. The number of decimal places and the minimum score are with the owner; the full rule is being recorded as ADR 0002.

Other earlier questions are resolved or deferred by the current direction:

- **Organizer authentication and judge join codes:** these are already represented in the current app and remain the Phase 1 starting point; no need to reopen unless implementation reveals a problem.
- **Closing scoring is now Phase 1.** The owner identified it as a basic-workflow requirement, so the deferral below no longer covers it; see the [spec](specs/organizer-closed-scoring.md). It needs a new column on `events` and a condition on the scores policy, so it waits on [ADR 0001](decisions/0001-schema-file-rerunnability.md).
- **Event dates, general statuses, and rounds:** still deferred. They are not present in the reviewed current workflow and are not needed to complete the stated Phase 1 steps. Closing scoring is the single exception above, and it is not a reason to build a general event lifecycle.
- **Release/pilot expectations:** not required to finish the stated Phase 1 screens. Pre-launch hardening is explicitly later work.
- **Offline sync:** explicitly later-phase work, after proving the basic online workflow.
- **Persistence:** SQLite via `expo-sqlite`; Drizzle is removed from the architecture.

Decisions are recorded as ADRs in [`docs/decisions/`](decisions/). Two are **Proposed** and awaiting the owner: [ADR 0001](decisions/0001-schema-file-rerunnability.md) on how `supabase/schema.sql` should be structured, which gates both remaining Phase 1 schema changes, and [ADR 0004](decisions/0004-event-room-code-purpose.md) on what the event room code is for.

## Implementation constraints

Follow `AGENTS.md` for Expo and React Native work. Consult the matching Expo SDK documentation before using Expo APIs, use Expo Router, do not hand-edit generated native directories, and use Expo-compatible dependency installation commands.
