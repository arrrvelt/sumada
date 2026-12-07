# Sumada (Tabulator): Product Plan and Decisions

Sumada is a mobile-first app for organizing judged events and calculating rankings from judges' scores. The immediate goal is to finish and prove the basic online event workflow. Offline scoring and sync, pre-launch hardening, and broader roadmap ideas follow later.

This is the primary project reference for product scope and decisions. `docs/product.md` summarizes code-backed implementation status, `docs/roadmap.md` gives a short phase overview, and `AGENTS.md` contains coding instructions. The original tabulator plan remains attached to the Multica issue as historical source material.

Decision labels used below:

- **Confirmed** — explicitly clarified by the owner.
- **Current implementation** — visible in the repository; it may not yet complete the intended workflow.
- **Verified by code inspection** — confirmed by reading the source, the Supabase schema and the git history. Nobody ran the app, walked the screens on a device, or ran the test suite as part of the check, so this is not runtime verification.
- **Owner-reported progress** — reported by the owner, not independently verified as a complete working feature.
- **Open** — needs a product decision before it can be treated as settled behavior.
- **Candidate** — retained as a possible later direction, not committed scope.

---

## 1. Product and architecture direction

| Area | Direction | Status |
|---|---|---|
| App framework | React Native with Expo; use Expo Router for navigation. The project is on Expo SDK 58. | Confirmed / current implementation |
| Local persistence | SQLite through `expo-sqlite`. Do not use Drizzle as the architecture choice. | Confirmed |
| Backend | Supabase is the current backend for authentication and event data. | Current implementation |
| Phase 1 connectivity | Complete the basic online workflow first. | Confirmed |
| Offline scoring and sync | A later phase, after the basic workflow is proven. | Confirmed |
| Local network / hotspot | Possible later work, after online and offline workflows are proven and the roadmap is revisited. | Candidate |
| QR joining, CSV/PDF exports, extra native networking modules | Not part of the confirmed Phase 1 scope. Revisit only when a later phase requires them. | Candidate |

Expo APIs and native behavior change between SDK releases. Follow the Expo constraints in `AGENTS.md`; do not treat suggestions in the original plan as permission to add libraries or native modules.

---

## 2. Core product model and roles

The current domain centers on an **event** that has criteria, contestants, and invited judges. Scores connect a judge, contestant, and criterion. Some details in the model remain future ideas rather than current requirements.

```text
Event
├── Criteria       (current: name, weight, maximum score)
├── Contestants    (current: name)
├── Judges         (current: name, join code, joined account link)
└── Scores         (current: one autosaved score per judge, contestant and criterion)
```

Judges enter and autosave scores in the current app (§8, step 9). What remains for Phase 1 is the organizer's results and ranking screen and the organizer-controlled close of scoring.

### Roles and current workflow

- **Organizer:** signs in, creates and lists events, and manages criteria, contestants, and judge invitations in the current app. Closing scoring for an event is a confirmed Phase 1 addition that the current app does not have yet (§8).
- **Judge:** joins an event using the personal join code the organizer created for them (see §6), then sees that event's contestants and enters a score per criterion on a per-contestant scoresheet. Both the join flow and the scoresheet exist; scoring autosaves as the judge types (§8, step 9).
- **Results viewer:** the organizer's results and ranking screen is planned as the last Phase 1 step. It is the next step to build, and open questions 3, 4 and 5 (§10) need answers as part of designing it.

The current screens establish a starting workflow, not every final product rule. Multi-round events, organizations, and a separate read-only viewer are later candidates.

---

## 3. Scoring and tabulation

### Current calculation behavior

The pure TypeScript utilities currently:

1. Calculate a judge's weighted total by summing `(score / criterion maximum) × criterion weight`.
2. Average the score sheets supplied for a contestant.
3. Rank scored contestants from highest total to lowest, skipping contestants with no sheets.
4. Accept an optional criterion whose average is used as a secondary sort value.

The event screen collects criterion names, weights, and maximum values. It displays whether total weight reaches 100% and prevents adding a criterion that would take the total above 100%. The utilities and setup UI do not define the complete event scoring lifecycle.

### Phase 1 direction

The Phase 1 goal includes judge score entry and organizer results with ranking. Judge score entry is built (§8, step 9); organizer results with ranking is the remaining calculation work. Weighted scoring is the current calculation approach. The first two rules below are settled by ADRs, the third follows from them and is built, and the rest remain **open** until agreed and reflected in the working flow:

- **Criterion scale:** settled. A score runs from **0 to the criterion's configured maximum**, and a judge may enter **one decimal place** (for example `8.5`). The maximum stays per criterion, as the event UI already has it. See [ADR 0002](decisions/0002-criterion-scale.md), which also records the cost of a minimum of 0: a deliberate zero and a missing score produce the same weighted total, so completeness must be judged from which score rows exist.
- **Score editing and submission:** settled. Scores autosave as the judge enters them, there is no submit step, a judge may revise freely while scoring is open, and the organizer closes scoring for the whole event. See [ADR 0003](decisions/0003-score-lifecycle.md) and [the organizer-closed scoring spec](specs/organizer-closed-scoring.md).
- **Clearing a score deletes its row:** settled, and built in the scoresheet. An empty input is not `0`. It writes no score, and if a score was already stored, the row is deleted (`src/app/judge/[contestantId].tsx`; `src/lib/score-input.ts` returns "empty" as its own answer, never an error and never `0`). This is not a new choice — it is the only behavior consistent with the two rules above. [ADR 0002](decisions/0002-criterion-scale.md) makes the presence of a `scores` row the only representation of "not scored", and [ADR 0003](decisions/0003-score-lifecycle.md) leaves a judge no submit step to retract through, so a cleared box has to become no row; keeping the old row would mean a judge who cleared a mistaken score still has it counted. Shipped in PR #13 and recorded here rather than as its own ADR, because there was no live option for the owner to choose between.
- **Completeness, and missing or partial scores:** define when results are provisional and when the organizer can treat them as complete, and whether to calculate from the scores received or wait for every judge and contestant. The utility averages the sheets it receives; that is calculation behavior, not a settled event policy. Options are written up in [ADR 0005](decisions/0005-results-completeness.md), **Proposed** — not an answer yet.
- **Tie handling:** confirm the intended tie-break behavior and what happens when scores remain tied. The current utility applies the optional criterion as a secondary sort value. Options are written up in [ADR 0006](decisions/0006-tie-behavior.md), **Proposed**.
- **Precision and display:** decide display rounding when the results screen is built; do not assume rounding rules from the older plan. Options are written up in [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Proposed**, which separates the displayed number of digits from the precision that decides ranking order.

A standing gap, recorded here but not scheduled as a task: `scores.score` is still an unconstrained `numeric` (`supabase/migrations/0001_initial_schema.sql:51-58`). The 0-to-maximum, one-decimal scale is enforced only in the app, at the single place scores are written, so a client that bypassed the screen could store any value. [ADR 0002](decisions/0002-criterion-scale.md) left a check constraint to the implementation, and PR #13 could not add one, so it is still open as work nobody has picked up.

Do not add alternative aggregation methods, rounds, or manual result overrides to Phase 1 without a new owner decision.

---

## 4. Offline storage and synchronization

**Confirmed boundary:** offline scoring and sync are not part of the initial basic Phase 1 workflow. They are scheduled for later, after the online workflow is proven.

**Current implementation:** the app initializes local SQLite tables, including a scores table. This schema is not a working offline scoresheet, outbox, or sync system. Existing event operations use Supabase.

When offline work is scheduled, decide its storage and synchronization behavior then. The original plan's append-only operation log, outbox, retry, idempotency, conflict handling, and sync-status UI remain design candidates, not adopted requirements.

---

## 5. Local network / hotspot mode

Local-network judging is a **later candidate**, not a Phase 1 or immediate implementation task. The original plan describes an organizer-hosted local server with device discovery and judge sync, along with platform permissions, foreground-host requirements, and venue-network limitations.

Revisit feasibility only after the basic online flow and the later offline phase are proven. Do not add LAN libraries, native permissions, or host-device behavior as part of the current scope.

---

## 6. Security and data handling

### Current evidence

- Supabase authentication and event data access are present in the app.
- **Judges join with their own personal join code, not the event room code.** Each judge row carries a unique `join_code` (`supabase/migrations/0001_initial_schema.sql:154`). The organizer generates it when adding a judge on the event screen (`src/app/event/[id].tsx:145`) and sees each judge's code and joined state there. The judge enters that code on the judge screen, which calls the `claim_judge` RPC (`src/app/judge.tsx:28`). That function is `security definer` and sets `judges.user_id` to the caller only when the code matches a judge that nobody has claimed yet (`supabase/migrations/0001_initial_schema.sql:157`), so a code works once and then belongs to that account.
- **The event `room_code` is not part of joining, and is no longer displayed.** It is generated when the event is created (`src/app/create-event.tsx:26`) and stored, but no screen shows it and no code path reads it to join an event or to authorize anyone. [ADR 0004](decisions/0004-event-room-code-purpose.md) is **Accepted**, and the two organizer display lines it named — one in the event list, one on the event screen — have been removed (BELL-14); the column stays. `events.room_code` keeps its `text unique not null` constraint (`supabase/migrations/0001_initial_schema.sql:7`), so the app still generates a unique code on every event creation — and the insert retries with a fresh code when it collides (BELL-10). "Not displayed" does not mean unused.
- The row-level security policies in `supabase/migrations/0001_initial_schema.sql` were reviewed as part of the step 1–8 check described in §8 — verified by code inspection, meaning the policy statements were read. That is not a security audit: nothing was tested against a live database, and concrete access policies still need review against the finished workflow before release.

### Decisions for later review

The original plan discusses judge-specific score access, join-code controls, audit history, device identity, and protecting local data. These are useful security topics, but the original recommendations are not automatically confirmed design decisions. Review concrete access policies and data handling against the implemented workflow before a production release. Pre-launch hardening is scheduled after Phase 1.

---

## 7. Later considerations

The original plan raised additional product and operational topics. Keep them visible for future review without making them current tasks:

- Multiple rounds and advancement rules.
- Alternative scoring formats, including rank-based scoring, trimmed means, or pass/fail rounds.
- Judge abstention or conflicts of interest.
- Result exports, printable reports, and announcement presentation.
- Accessibility, localization, event dates/time zones, and long-event battery use.
- Dark mode. The app is pinned to light mode (`app.json` sets `"userInterfaceStyle": "light"`), so the theme helpers in `src/hooks/use-theme.ts` and `src/constants/theme.ts` only ever resolve light colors. Supporting dark mode is a candidate, not a current capability.
- Device loss, data retention, and recovery.
- Organizations, templates, pricing, and a web dashboard.
- Local-network hosting and its device, network, and platform constraints.

Bring an item into the roadmap only when the basic workflow has been proven and the owner chooses to prioritize it.

---

## 8. Phase 1 scope

### Goal

Finish the basic online organizer-to-judge-to-results workflow in Sumada.

### Current starting point

- Organizer event list and event creation backed by Supabase.
- Event setup UI for criteria, contestants, and judges with join codes.
- Judge code-joining flow.
- Judge scoresheet: a joined judge sees their event's contestants and enters an autosaved score per criterion.
- Weighted score and ranking utilities with tests.
- SQLite local schema initialization.

### Step 9, the judge scoresheet: complete

**Verified by code inspection, not at runtime.** Both halves are in place. On the database side, the `scores` table and the "Judges manage their own scores" policy (`supabase/migrations/0001_initial_schema.sql:272-294`). On the screen side, the judge screen lists the contestants of the judge's event (`src/app/judge.tsx`) and tapping one opens a per-contestant scoresheet that lists the event's criteria with their weight and maximum, loads the judge's existing scores, and writes each score as it is entered (`src/app/judge/[contestantId].tsx`) — upserting on the judge, contestant and criterion triple, deleting the row when a box is cleared (§3), and telling the judge when input is rejected or a write fails. Input validation is a pure function in `src/lib/score-input.ts`, covered by `src/lib/score-input.test.ts`.

This follows [ADR 0003](decisions/0003-score-lifecycle.md) — autosave, no submit step, revisable while scoring is open — and the scale in [ADR 0002](decisions/0002-criterion-scale.md). Lint, typecheck and the test suites pass, but nobody has walked the screen on a device, so step 9 carries the same qualifier as steps 1–8: complete by code inspection, not verified at runtime.

### Remaining Phase 1 work

- **Step 10:** complete organizer results and ranking; the owner reports this as the last of the numbered steps. **It is blocked on three owner decisions** — results completeness ([ADR 0005](decisions/0005-results-completeness.md)), tie behavior ([ADR 0006](decisions/0006-tie-behavior.md)) and results precision and rounding ([ADR 0007](decisions/0007-results-precision-and-rounding.md)). All three are **Proposed**, so the options are written up but nothing is decided; do not build the screen on a Proposed ADR.
- **Organizer-closed scoring:** the organizer can close scoring for an event and reopen it, ending the judging period for every judge at once. Added by the owner as a basic-workflow requirement and specified in [`docs/specs/organizer-closed-scoring.md`](specs/organizer-closed-scoring.md). It needs a new column on `events` and a condition on the scores policy; [ADR 0001](decisions/0001-schema-file-rerunnability.md) is now **Accepted**, so that gate is cleared and both land in one new numbered migration. This is the one event-status-like capability inside Phase 1; general event statuses, dates and rounds stay deferred.

### How steps 1–9 were verified

All nine completed steps are **verified by code inspection** and none at runtime, but they were checked at different times and by different reviews, so the evidence differs.

**Steps 1–8**, including the Expo SDK 58 upgrade and the SQL policy review, were checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history. What was read: the sign-in screen, the auth gate and route guards, event creation and listing, the event screen with criteria weight capping and contestants, per-judge join codes with collision retry, the `claim_judge` flow, the row-level security policies, and the Expo SDK 58 upgrade.

**Step 9** was checked against `main` after PR #13; what was read is listed in its subsection above.

Nobody ran the app, walked the screens on a device, or ran the test suite as part of any of those checks, so no step is verified at runtime. Confirm the flows on a device before treating Phase 1 as proven.

### Out of Phase 1

- Offline scoring and synchronization.
- Pre-launch hardening.
- Local-network / hotspot mode.
- Multiple rounds, alternate scoring methods, PDF export, projector or public leaderboard, organizations, billing, and localization.

---

## 9. Phased roadmap

The numbered steps 1–10 are **Phase 1 steps**. Phase 0 is project and data setup and is not part of that numbering.

| Phase | Goal | Scope and status |
|---|---|---|
| 0. Foundations | Establish the app and data foundation. | Complete: the Expo app with Expo Router, the Supabase project for authentication and event data, and local SQLite initialization. Not covered by the step numbering. |
| 1. Basic online workflow | Complete a usable organizer, judge, and results flow. | In progress. Steps 1–9 — the organizer and judge screens, the Expo SDK 58 upgrade, the SQL policy review, and the judge scoresheet — are complete, verified by code inspection and not yet at runtime (§8). Remaining: organizer results and ranking (step 10) and organizer-closed scoring. |
| 2. Offline and readiness | Prove offline scoring/sync and complete pre-launch hardening. | Later phase; design details remain open until Phase 1 is proven. |
| 3. Local network | Support scoring on a local network without internet, if still needed. | Candidate; revisit after online and offline workflows work. |
| 4. Contest formats and presentation | Add selected formats and event presentation features. | Candidate: rounds, alternative scoring, exports, leaderboard or announcement views, dark mode, accessibility and localization work. |
| 5. Product expansion | Consider broader organizational and commercial features. | Candidate: organizations, billing, templates, and web dashboard. |

---

## 10. Decisions and open questions

### Confirmed direction

1. **Framework:** Expo and React Native.
2. **Backend:** Supabase.
3. **Local persistence:** SQLite through `expo-sqlite`; Drizzle is not part of the chosen architecture.
4. **Immediate goal:** finish and prove the basic online event flow first.
5. **Offline work:** offline scoring/sync and pre-launch hardening come after Phase 1.
6. **Current join flow:** organizer authentication and judge code joining remain the starting point.
7. **Learning goal:** learning the selected tools matters alongside shipping the product.

### Settled for the Phase 1 scoring flow

Questions 1 and 2 of the original list are no longer open; they are decided in ADRs.

1. **Criterion scale** — [ADR 0002](decisions/0002-criterion-scale.md), **Accepted**: a score runs from **0 to the criterion's configured maximum**, with **one decimal place** allowed (`8.5`). Decimals are optional and the maximum stays per criterion. The accepted cost of the minimum of 0 is that a deliberate zero and a missing score produce the same weighted total, so code that loads scores for tabulation must keep row presence rather than filling absent criteria with 0.
2. **Score lifecycle** — [ADR 0003](decisions/0003-score-lifecycle.md), **Accepted**: scores autosave, there is no submit step, a judge may revise while scoring is open, and the organizer closes scoring for the whole event. The close is specified in [`docs/specs/organizer-closed-scoring.md`](specs/organizer-closed-scoring.md).

Building the scoresheet settled one further rule, which follows from these two rather than deciding anything new: **clearing a score box deletes its `scores` row**, so a score a judge takes back stops counting. It has no ADR of its own; it is recorded in §3 with the reasoning.

### Still open for the Phase 1 scoring flow

Numbering is kept from the original list, so these three questions keep the numbers they have always had.

All three now have an ADR with options written up and **Status: Proposed**, waiting on the owner. **A Proposed ADR is not an answer** — these questions stay open until the owner chooses and the ADR is set to Accepted. **Step 10 — organizer results and ranking — needs all three decided**, and questions 4 and 5 are coupled: how often a tie occurs depends on the precision that decides ranking order.

3. When are results complete, and how should missing or partial scores affect rankings? See [ADR 0005](decisions/0005-results-completeness.md), **Proposed**. **Constraint on any answer:** completeness must be defined by **which `scores` rows exist**, not by inspecting score values. [ADR 0002](decisions/0002-criterion-scale.md) sets the minimum score at 0, so a value of 0 cannot be read as "not scored", and [ADR 0003](decisions/0003-score-lifecycle.md) adds no per-judge submit to read instead. The database keeps the distinction — one row per judge, contestant and criterion (`supabase/migrations/0001_initial_schema.sql:51-58`) — so an unentered score has no row at all.
4. What tie behavior should the organizer results screen show? See [ADR 0006](decisions/0006-tie-behavior.md), **Proposed**.
5. How should results be rounded for display? See [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Proposed**. That ADR splits the question in two: how many digits the organizer sees, and what precision decides ranking order. They are separate decisions.

The three questions above take **four** answers, because question 5 is two decisions. In the order worth reading them:

| # | Answer needed | Where the options are |
|---|---|---|
| 5B | What precision decides ranking order — full precision, display precision, or a fixed finer precision | [ADR 0007](decisions/0007-results-precision-and-rounding.md) part B |
| 4 | What the screen shows on a tie | [ADR 0006](decisions/0006-tie-behavior.md) |
| 5A | How many digits the organizer sees | [ADR 0007](decisions/0007-results-precision-and-rounding.md) part A |
| 3 | When results are complete, and what a partially filled sheet counts as | [ADR 0005](decisions/0005-results-completeness.md) — an option, plus its sub-question |

5B comes first because it decides how often a tie occurs at all, and so how much question 4 matters.

These questions block only step 10; nothing else in the documented direction waits on them, and organizer-closed scoring is free to proceed. When the owner decides each one, set its ADR to Accepted with the chosen option, update the entry above, and update the product and roadmap summaries to match.

### Technical decisions

Architecture decisions are recorded as ADRs in `docs/decisions/`. **Three ADRs are Proposed and awaiting the owner — 0005, 0006 and 0007, listed below.** ADRs 0001 to 0004 are Accepted, so they can be built on; nothing may be built on a Proposed one.

1. [How the schema file should be structured](decisions/0001-schema-file-rerunnability.md) — **Accepted**: the file moves to `supabase/migrations/0001_initial_schema.sql` unchanged, and every later change is a new numbered migration (`NNNN_<short_snake_case_description>.sql`). Nothing appends to the initial file again. This clears the gate on both schema changes Phase 1 needs. The move has been performed (BELL-13), and the paths cited in these docs point at the new file.
2. [Criterion scale](decisions/0002-criterion-scale.md) — **Accepted**: 0 to the criterion's maximum, one decimal place.
3. [Score lifecycle](decisions/0003-score-lifecycle.md) — **Accepted**: autosave, no submit step, organizer closes scoring for the event.
4. [What the event room code is for](decisions/0004-event-room-code-purpose.md) — **Accepted**: stop displaying it, keep the column. No schema change, and the generation and its collision handling stay as they are.
5. [When results are complete, and what missing or partial scores do to a ranking](decisions/0005-results-completeness.md) — **Proposed**, open question 3. Options run from ranking whatever rows exist and labelling it provisional, through requiring the full judge × contestant × criterion grid, to tying "final" to the organizer's close. A sub-question every option but one has to answer: what a partially filled sheet counts as.
6. [Tie behavior on the results screen](decisions/0006-tie-behavior.md) — **Proposed**, open question 4. Options: leave today's silent distinct ranks, share a rank and show the tie, configure the existing optional tie-break criterion, or mark the tie unresolved for the organizer to settle.
7. [Results precision and display rounding](decisions/0007-results-precision-and-rounding.md) — **Proposed**, open question 5. Two separate answers are needed: how many digits are displayed, and what precision decides ranking order.

ADRs 0005, 0006 and 0007 are all needed by Phase 1 step 10, and 0006 depends on the ranking-precision half of 0007. Nothing in step 10 should be built before the owner decides them.

If a new technical question comes up, add it here as a new ADR with **Status: Proposed** and do not build on it until the owner decides.
