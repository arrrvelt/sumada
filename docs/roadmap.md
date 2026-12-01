# Sumada roadmap

The [Tabulator plan](tabulator-plan.md) is the primary reference for product scope, architecture direction, and decisions. This page summarizes phases and progress.

This roadmap reflects the owner's latest clarification and the current repository. The attached tabulator plan is background material; its full MVP scope is not the immediate goal. Build and prove the basic workflow first, then pursue the broader roadmap.

## Phase 1 — Basic online event workflow

**Goal:** finish the core event workflow in the current app.

**Progress reported by the owner:**

- Steps 1–8 complete, including the Expo SDK 58 upgrade and SQL policy review.
- Step 9, judge scoresheet, in progress.
- Step 10, organizer results and ranking, is the final Phase 1 step.

The progress above is owner-reported; confirm completion against working app behavior as these steps land.

## Later phases

- Offline score storage and synchronization, plus pre-launch hardening, are scheduled after Phase 1.
- The attached plan's local-network/hotspot mode, multiple rounds, alternative scoring formats, PDF exports, projector/leaderboard view, organizations, billing, and localization remain roadmap candidates. They are not Phase 1 tasks and should be reconsidered after the basic workflow is proven.

## Decisions still needed for the basic workflow

These are the details behind the earlier request for owner input; they are narrower than the initial list:

- **Scoring lifecycle and completeness:** define draft/edit, submission, whether judges may revise, and when results count as complete. Existing screens do not yet provide the scoresheet/results workflow; the utility averages supplied sheets but does not define submission state.
- **Missing or partial scores:** decide whether rankings use available scores or wait for all active judges and contestants. Current utility behavior averages the sheets supplied, so that behavior alone should not be mistaken for an event policy.
- **Criterion scale:** current setup has weight and maximum score; decide whether Phase 1 needs minimum values or fractional increments.

Other earlier questions are resolved or deferred by the current direction:

- **Organizer authentication and judge join codes:** these are already represented in the current app and remain the Phase 1 starting point; no need to reopen unless implementation reveals a problem.
- **Event dates, statuses, and rounds:** not present in the reviewed current workflow and not needed to complete the stated Phase 1 steps. Defer them unless the owner identifies a basic-workflow requirement.
- **Release/pilot expectations:** not required to finish the stated Phase 1 screens. Pre-launch hardening is explicitly later work.
- **Offline sync:** explicitly later-phase work, after proving the basic online workflow.
- **Persistence:** SQLite via `expo-sqlite`; Drizzle is removed from the architecture.

## Implementation constraints

Follow `AGENTS.md` for Expo and React Native work. Consult the matching Expo SDK documentation before using Expo APIs, use Expo Router, do not hand-edit generated native directories, and use Expo-compatible dependency installation commands.
