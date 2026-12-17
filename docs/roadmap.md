# Sumada roadmap

The [Tabulator plan](tabulator-plan.md) is the primary reference for product scope, architecture direction, and decisions. This page summarizes phases and progress.

This roadmap reflects the owner's latest clarification and the current repository. The attached tabulator plan is background material; its full MVP scope is not the immediate goal. Build and prove the basic workflow first, then pursue the broader roadmap.

## Phase 1 — Basic online event workflow

**Goal:** finish the core event workflow in the current app.

**Progress:**

- Steps 1–8 complete, including the Expo SDK 58 upgrade and SQL policy review. **Verified by code inspection** — checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history.
- Step 9, judge scoresheet, done in code. Its database policy portion is done (`supabase/migrations/0001_initial_schema.sql:272-294`), a joined judge sees the contestants of their event (`src/app/judge.tsx`), and tapping one opens a scoresheet that validates and autosaves a score per criterion (`src/app/judge/[contestantId].tsx`). Not yet walked on a device.
- Organizer-closed scoring, added by the owner as a basic-workflow requirement, is done in code and no longer remaining ([spec](specs/organizer-closed-scoring.md)). The column and the scores policies are in `supabase/migrations/0002_add_events_scoring_closed.sql`, the organizer closes and reopens from the event screen (`src/app/event/[id].tsx`) — confirming first, against what is and is not scored (`src/lib/score-completeness.ts`, `src/components/close-scoring-confirmation.tsx`) — and the judge scoresheet renders a read-only state when scoring has closed (`src/app/judge/[contestantId].tsx`). The database rule is verified by `supabase/tests/0002_scoring_closed.sql`; not yet walked on a device.
- Step 10, organizer results and ranking, is done in code. The organizer opens a results screen from their event (`src/app/results/[id].tsx`) and sees its contestants ranked by weighted total at two decimal places, a shared rank shown as *tied*, and a contestant with no complete sheet shown as "not scored yet" rather than last. The ranking is `rankContestants` unchanged; what the screen adds is the caller's half of [ADR 0005](decisions/0005-results-completeness.md) — partial sheets held out of the average and reported as missing, completeness counted from which `scores` rows exist, claimed judges only (`src/lib/results.ts`) — and the two-decimal display rule (`src/lib/result-number.ts`). Both are pure modules with tests. Not yet walked on a device.
- The gap that explains an order the printed totals do not is done in code (BELL-31), on that same screen rather than a new one. Where two adjacent contestants hold different ranks but their totals print the same, a line states the gap that separated them; both totals keep printing `96.60`. The decision is a third pure module with tests (`src/lib/result-gap.ts`), rounding the gap with the comparator's own `forComparison` at four decimal places so the number shown is the one that placed them. Nothing about ranking or rounding moved. Not yet walked on a device.

The steps 1–8 check was code inspection only: nobody ran the app, walked the screens on a device, or ran the test suite. Confirm the flows against working app behavior before treating Phase 1 as proven.

## Later phases

- Offline score storage and synchronization, plus pre-launch hardening, are scheduled after Phase 1.
- The attached plan's local-network/hotspot mode, multiple rounds, alternative scoring formats, PDF exports, projector/leaderboard view, organizations, billing, and localization remain roadmap candidates. They are not Phase 1 tasks and should be reconsidered after the basic workflow is proven.

## Decisions for the basic workflow

**Every decision the basic workflow waited on is now settled.** The three that step 10 needed were answered by the owner and are recorded as Accepted ADRs:

- **Results completeness:** settled — the organizer's close marks results **final**; row counts drive what is displayed at all times; a sheet counts only when it has a row for every criterion, so partial sheets are held out of the average and reported as missing; "every judge" means claimed judges only. The answer is expressed in terms of which score rows exist, as it had to be: with no per-judge submit (ADR 0003) nothing in the data marks a judge as finished, and with a minimum score of 0 ([ADR 0002](decisions/0002-criterion-scale.md)) a zero cannot be read as "not scored". [ADR 0005](decisions/0005-results-completeness.md), **Accepted**.
- **Tie behavior** on the results screen: settled — the organizer declares a tie-break criterion for the event, and where that still ties contestants share a rank and the screen says *tied*. A shared rank is numbered densely, 1, 1, 2, so no place is ever skipped. [ADR 0006](decisions/0006-tie-behavior.md), **Accepted**.
- **Display rounding, and the precision that decides ranking order** — two separate decisions, both answered: two decimal places displayed, calculations at full precision, ranking compared at four decimal places on both the contestant's total and the tie-break criterion average. [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Accepted**.

The sub-choice that was left open is answered too, on 2026-12-16: **what gets rounded** is **the same rule everywhere a number appears** — two decimal places on every result number the organizer sees, not the contestant's total alone. The second question carried with it, **how an order the printed totals do not explain is explained**, is answered as well. It was **out of step 10's scope** and is its own issue, BELL-31, designed once the results screen existed — and now that it does, the design is chosen: the screen **states the gap between the two contestants**. Two totals that both print `96.60` keep printing `96.60`, and a line says one is ahead by `0.0022`. The owner chose that over a per-judge breakdown view, which is no longer scheduled, and over revealing four-place totals, because a difference between two totals is not a result number — so the gap can carry its own precision while the rounding rule for score numbers stays single. Neither question was an ADR question; both are recorded in [ADR 0007](decisions/0007-results-precision-and-rounding.md) and `docs/tabulator-plan.md` §10. **No decision the basic workflow needs is open**, and nothing already built waits on one.

**The two display questions the gap implies are settled as well**, answered on 2026-12-17 and recorded as **Accepted** in [ADR 0007](decisions/0007-results-precision-and-rounding.md): the gap prints at **four decimal places, subtracting the totals as the comparator saw them** — each rounded to four places, then subtracted, so the gap shown is the gap that placed them and can never print `0.0000` beside two different ranks — and it is shown **only where the two totals print identically at two decimal places**, each adjacent pair in a group of three or more carrying its own. The owner turned down subtracting the raw totals and turned down showing a gap beside every pair. Both are display only and neither touches ranking. **BELL-31 has since built both**, implementing that record rather than picking it — see the Phase 1 progress above.

Decided earlier:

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

Decisions are recorded as ADRs in [`docs/decisions/`](decisions/). All seven are **Accepted** and can be built on: [0001](decisions/0001-schema-file-rerunnability.md) schema file structure, [0002](decisions/0002-criterion-scale.md) criterion scale, [0003](decisions/0003-score-lifecycle.md) score lifecycle, [0004](decisions/0004-event-room-code-purpose.md) event room code, [0005](decisions/0005-results-completeness.md) results completeness, [0006](decisions/0006-tie-behavior.md) tie behavior, and [0007](decisions/0007-results-precision-and-rounding.md) results precision and rounding. There is no Proposed ADR at present, and nothing marked Proposed inside one either — the two display questions 0007 carried that way were accepted on 2026-12-17.

**Step 10 — organizer results and ranking — is built**, on all three decisions and on the two sub-choices above. Each of 0005, 0006 and 0007 names follow-on work in its Consequences that is deliberately separate from the screen. Two of those are **done**: `rankContestants` now compares totals at four decimal places and numbers a shared rank densely (BELL-25). The nullable tie-break criterion column on `events` is **done** — `supabase/migrations/0003_add_events_tie_break_criterion.sql`, with the organizer's choice on the event screen — so the configuration behind `rankContestants`' `tieBreakerId` now exists; passing it to a ranking is still its own issue. The close-confirmation step is **done** too (BELL-26), and belongs to organizer-closed scoring above rather than to step 10.

## Implementation constraints

Follow `AGENTS.md` for Expo and React Native work. Consult the matching Expo SDK documentation before using Expo APIs, use Expo Router, do not hand-edit generated native directories, and use Expo-compatible dependency installation commands.
