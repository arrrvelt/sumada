# Sumada roadmap

The [Tabulator plan](tabulator-plan.md) is the primary reference for product scope, architecture direction, and decisions. This page summarizes phases and progress.

This roadmap reflects the owner's latest clarification and the current repository. The attached tabulator plan is background material; its full MVP scope is not the immediate goal. Build and prove the basic workflow first, then pursue the broader roadmap.

## Phase 1 — Basic online event workflow

**Goal:** finish the core event workflow in the current app.

**Progress:**

- Steps 1–8 complete, including the Expo SDK 58 upgrade and SQL policy review. **Verified by code inspection** — checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history.
- Step 9, judge scoresheet, done in code. Its database policy portion is done (`supabase/migrations/0001_initial_schema.sql:272-294`), a joined judge sees the contestants of their event (`src/app/judge.tsx`), and tapping one opens a scoresheet that validates and autosaves a score per criterion (`src/app/judge/[contestantId].tsx`). Not yet walked on a device.
- Organizer-closed scoring, added by the owner as a basic-workflow requirement, is done in code and no longer remaining ([spec](specs/organizer-closed-scoring.md)). The column and the scores policies are in `supabase/migrations/0002_add_events_scoring_closed.sql`, the organizer closes and reopens from the event screen (`src/app/event/[id].tsx`), and the judge scoresheet renders a read-only state when scoring has closed (`src/app/judge/[contestantId].tsx`). The database rule is verified by `supabase/tests/0002_scoring_closed.sql`; not yet walked on a device.
- Step 10, organizer results and ranking, is the last remaining Phase 1 step and has not started.

The steps 1–8 check was code inspection only: nobody ran the app, walked the screens on a device, or ran the test suite. Confirm the flows against working app behavior before treating Phase 1 as proven.

## Later phases

- Offline score storage and synchronization, plus pre-launch hardening, are scheduled after Phase 1.
- The attached plan's local-network/hotspot mode, multiple rounds, alternative scoring formats, PDF exports, projector/leaderboard view, organizations, billing, and localization remain roadmap candidates. They are not Phase 1 tasks and should be reconsidered after the basic workflow is proven.

## Decisions still needed for the basic workflow

These are the details behind the earlier request for owner input; they are narrower than the initial list. Each now has an ADR with options written up and **Status: Proposed** — the owner has not chosen yet, so all three are still open, and step 10 needs all three.

- **Results completeness:** decide whether rankings use available scores or wait for all judges and contestants, and when the organizer may treat results as final. Current utility behavior averages the sheets supplied, so that behavior alone should not be mistaken for an event policy. With no per-judge submit (ADR 0003), nothing in the data marks a judge as finished, and with a minimum score of 0 ([ADR 0002](decisions/0002-criterion-scale.md)) a zero cannot be read as "not scored" — so the answer has to be expressed in terms of which score rows exist. Options: [ADR 0005](decisions/0005-results-completeness.md), **Proposed**.
- **Tie behavior** on the results screen. Options: [ADR 0006](decisions/0006-tie-behavior.md), **Proposed**.
- **Display rounding, and the precision that decides ranking order** — two separate decisions. Options: [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Proposed**.

Decided since:

- **Scoring lifecycle:** settled — autosave, no submit step, judges may revise while scoring is open, and the organizer closes scoring for the event ([ADR 0003](decisions/0003-score-lifecycle.md), [spec](specs/organizer-closed-scoring.md)).
- **Criterion scale:** settled — a score runs from 0 to the criterion's configured maximum, with one decimal place allowed ([ADR 0002](decisions/0002-criterion-scale.md)).
- **Schema file structure:** settled — `supabase/schema.sql` moves to `supabase/migrations/0001_initial_schema.sql` unchanged, and every later change is a new numbered migration ([ADR 0001](decisions/0001-schema-file-rerunnability.md)). The move has been performed (BELL-13).
- **The event room code:** settled — stop displaying it, keep the column ([ADR 0004](decisions/0004-event-room-code-purpose.md)). The column keeps its `unique not null` constraint, so generation and collision handling on event creation stay necessary.

Other earlier questions are resolved or deferred by the current direction:

- **Organizer authentication and judge join codes:** these are already represented in the current app and remain the Phase 1 starting point; no need to reopen unless implementation reveals a problem.
- **Closing scoring is now Phase 1, and it is built.** The owner identified it as a basic-workflow requirement, so the deferral below no longer covers it; see the [spec](specs/organizer-closed-scoring.md). The new column on `events` and the conditions on the scores policies landed together in `supabase/migrations/0002_add_events_scoring_closed.sql`, the one new numbered migration [ADR 0001](decisions/0001-schema-file-rerunnability.md) calls for.
- **Event dates, general statuses, and rounds:** still deferred. They are not present in the reviewed current workflow and are not needed to complete the stated Phase 1 steps. Closing scoring is the single exception above, and it is not a reason to build a general event lifecycle.
- **Release/pilot expectations:** not required to finish the stated Phase 1 screens. Pre-launch hardening is explicitly later work.
- **Offline sync:** explicitly later-phase work, after proving the basic online workflow.
- **Persistence:** SQLite via `expo-sqlite`; Drizzle is removed from the architecture.

Decisions are recorded as ADRs in [`docs/decisions/`](decisions/). The first four — [0001](decisions/0001-schema-file-rerunnability.md) schema file structure, [0002](decisions/0002-criterion-scale.md) criterion scale, [0003](decisions/0003-score-lifecycle.md) score lifecycle, [0004](decisions/0004-event-room-code-purpose.md) event room code — are **Accepted** and can be built on.

Three are **Proposed and awaiting the owner**: [0005](decisions/0005-results-completeness.md) results completeness, [0006](decisions/0006-tie-behavior.md) tie behavior, and [0007](decisions/0007-results-precision-and-rounding.md) results precision and rounding. They cover the three open questions above. **Step 10 — organizer results and ranking — is blocked on all three**, and nothing may be built on a Proposed ADR. Organizer-closed scoring is not blocked by them.

## Implementation constraints

Follow `AGENTS.md` for Expo and React Native work. Consult the matching Expo SDK documentation before using Expo APIs, use Expo Router, do not hand-edit generated native directories, and use Expo-compatible dependency installation commands.
