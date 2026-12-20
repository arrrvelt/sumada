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
└── Scores         (table exists locally; complete judge scoring flow is in progress)
```

### Roles and current workflow

- **Organizer:** signs in, creates and lists events, and manages criteria, contestants, and judge invitations in the current app. Closing scoring for an event is a confirmed Phase 1 addition that the current app does not have yet (§8).
- **Judge:** joins an event using the personal join code the organizer created for them (see §6). The join flow exists; the judge scoresheet is the next Phase 1 step.
- **Results viewer:** the organizer's results and ranking screen is planned as the last Phase 1 step.

The current screens establish a starting workflow, not every final product rule. Multi-round events, organizations, and a separate read-only viewer are later candidates.

---

## 3. Scoring and tabulation

### Current calculation behavior

The pure TypeScript utilities currently:

1. Calculate a judge's weighted total by summing `(score / criterion maximum) × criterion weight`.
2. Average the score sheets supplied for a contestant.
3. Rank scored contestants from highest total to lowest, skipping contestants with no sheets.
4. Accept an optional criterion whose average is used as a secondary sort value.
5. Compare **both the total and the tie-break criterion average** at **four decimal places** ([ADR 0007](decisions/0007-results-precision-and-rounding.md) part B), so floating-point noise never decides a placement at either step of the sort. Nothing is rounded for storage or display.
6. Give contestants that nothing separates — equal at four decimal places, and not separated by the tie-break criterion either — a **shared rank, numbered densely** ([ADR 0006](decisions/0006-tie-behavior.md)): 100, 95, 95, 90 ranks as 1, 2, 2, 3. Each result carries a `tied` flag so a caller can tell a shared rank from a distinct one.

The event screen collects criterion names, weights, and maximum values. It displays whether total weight reaches 100% and prevents adding a criterion that would take the total above 100%. The utilities and setup UI do not define the complete event scoring lifecycle.

### Phase 1 direction

The Phase 1 goal includes judge score entry and organizer results with ranking. Weighted scoring is the current calculation approach. **All five rules below are settled by ADRs**; the details are in §10 and in the ADRs themselves:

- **Criterion scale:** settled. A score runs from **0 to the criterion's configured maximum**, and a judge may enter **one decimal place** (for example `8.5`). The maximum stays per criterion, as the event UI already has it. See [ADR 0002](decisions/0002-criterion-scale.md), which also records the cost of a minimum of 0: a deliberate zero and a missing score produce the same weighted total, so completeness must be judged from which score rows exist.
- **Score editing and submission:** settled. Scores autosave as the judge enters them, there is no submit step, a judge may revise freely while scoring is open, and the organizer closes scoring for the whole event. See [ADR 0003](decisions/0003-score-lifecycle.md) and [the organizer-closed scoring spec](specs/organizer-closed-scoring.md).
- **Completeness, and missing or partial scores:** settled. The organizer's close marks results **final**, row counts drive what is displayed at all times, and a sheet counts only when it has a row for every criterion — partial sheets are held out of the average and reported as missing. "Every judge" means claimed judges only. See [ADR 0005](decisions/0005-results-completeness.md), **Accepted**. The utilities keep averaging the sheets they are handed; the filter belongs to the caller.
- **Tie handling:** settled. The organizer declares a tie-break criterion for the event, using the optional criterion the utility already applies as a secondary sort; where that still ties, contestants share a rank and the screen says *tied*. See [ADR 0006](decisions/0006-tie-behavior.md), **Accepted**.
- **Precision and display:** settled. Two decimal places displayed — on **every result number the organizer sees**, not the total alone — calculations at full precision, and ranking compared at four decimal places on **both the total and the tie-break average**. Where that order looks arbitrary because two totals print the same, the screen **states the gap between the two contestants** instead of printing finer totals: a difference is not a result number, so it carries its own precision and the rounding rule for score numbers stays single. Do not assume rounding rules from the older plan. See [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Accepted**, which separates the displayed number of digits from the precision that decides ranking order. The gap's own two display questions are settled there as well: it prints at four decimal places, subtracting the totals as the comparator saw them, and appears only where the two totals print identically.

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
- Weighted score and ranking utilities with tests.
- SQLite local schema initialization.

### Remaining Phase 1 work

- **Step 9:** complete the judge scoresheet and its score entry flow. Its database half is in place — the `scores` table and the "Judges manage their own scores" policy (`supabase/migrations/0001_initial_schema.sql:272-294`) — and the judge screen now lists the contestants of the judge's event (`src/app/judge.tsx`). What remains is score entry: the inputs that write `scores` rows. Scoring behavior follows [ADR 0003](decisions/0003-score-lifecycle.md): autosave, no submit step, revisable while scoring is open.
- **Step 10, organizer results and ranking, is done in code.** The organizer opens a results screen from their event (`src/app/results/[id].tsx`) and sees its contestants ranked by weighted total, two decimal places, with a shared rank shown as *tied* and a contestant with no complete sheet shown as "not scored yet". The three owner decisions it waited on are all **Accepted** — results completeness ([ADR 0005](decisions/0005-results-completeness.md)), tie behavior ([ADR 0006](decisions/0006-tie-behavior.md)) and results precision and rounding ([ADR 0007](decisions/0007-results-precision-and-rounding.md)) — and the screen implements them: `src/lib/results.ts` keeps partial sheets out of the average and counts completeness from which `scores` rows exist, `src/lib/result-number.ts` holds the two-decimal display rule, and the ranking itself is still `rankContestants`. Not yet walked on a device. **The gap that explains an order the printed totals do not has since been added to that same screen** (BELL-31 — the owner chose it on 2026-12-16 over a breakdown view, which is no longer scheduled): where two adjacent contestants hold different ranks but their totals print the same, a line states the gap that separated them, decided by a third pure module with tests (`src/lib/result-gap.ts`). It moved no ranking or rounding semantics; the one change to `src/tabulation/weighted.ts` is that `forComparison` and `RANK_COMPARISON_DECIMALS` are exported, so the gap is rounded by the function that decided the order rather than by a second copy of the four. **The other follow-on work each ADR's Consequences name — reading `events.tie_break_criterion_id` into a ranking — has since shipped as BELL-37**: the screen selects the column and `src/lib/results.ts` hands the declared criterion to `rankContestants` as its existing `tieBreakerId`, so the organizer's declaration separates contestants the total cannot. Nothing in `src/tabulation/` changed for it either, and an event with nothing declared ranks as it did before.
- **Organizer-closed scoring:** the organizer can close scoring for an event and reopen it, ending the judging period for every judge at once. Added by the owner as a basic-workflow requirement and specified in [`docs/specs/organizer-closed-scoring.md`](specs/organizer-closed-scoring.md). It needs a new column on `events` and a condition on the scores policy; [ADR 0001](decisions/0001-schema-file-rerunnability.md) is now **Accepted**, so that gate is cleared and both land in one new numbered migration. This is the one event-status-like capability inside Phase 1; general event statuses, dates and rounds stay deferred.

### Verification of steps 1–8

Steps 1–8, including the Expo SDK 58 upgrade and the SQL policy review, are **verified by code inspection**. They were checked twice, by two separate agent reviews, against `main` before and at PR #2 (merge commit `c50cf2e`), by reading the source, the Supabase schema and the git history. What was read: the sign-in screen, the auth gate and route guards, event creation and listing, the event screen with criteria weight capping and contestants, per-judge join codes with collision retry, the `claim_judge` flow, the row-level security policies, and the Expo SDK 58 upgrade.

Nobody ran the app, walked the screens on a device, or ran the test suite as part of those checks, so none of these steps is verified at runtime. Confirm the flows on a device before treating Phase 1 as proven.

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
| 1. Basic online workflow | Complete a usable organizer, judge, and results flow. | In progress. Steps 1–8 — the organizer and judge screens, the Expo SDK 58 upgrade, and the SQL policy review — are complete, verified by code inspection and not yet at runtime (§8). Step 9 (judge scoresheet), step 10 (organizer results and ranking) and organizer-closed scoring are all done in code; nothing in the flow has been walked on a device. |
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

**All five questions of the original list are now decided in ADRs. None is open.** Numbering is kept from the original list, so each question keeps the number it has always had.

1. **Criterion scale** — [ADR 0002](decisions/0002-criterion-scale.md), **Accepted**: a score runs from **0 to the criterion's configured maximum**, with **one decimal place** allowed (`8.5`). Decimals are optional and the maximum stays per criterion. The accepted cost of the minimum of 0 is that a deliberate zero and a missing score produce the same weighted total, so code that loads scores for tabulation must keep row presence rather than filling absent criteria with 0.
2. **Score lifecycle** — [ADR 0003](decisions/0003-score-lifecycle.md), **Accepted**: scores autosave, there is no submit step, a judge may revise while scoring is open, and the organizer closes scoring for the whole event. The close is specified in [`docs/specs/organizer-closed-scoring.md`](specs/organizer-closed-scoring.md).
3. **Results completeness, and what missing or partial scores do** — [ADR 0005](decisions/0005-results-completeness.md), **Accepted**: option 4, with sub-question (b), counting claimed judges only. The organizer's close marks results **final**; row counts drive what is displayed at all times, including after the close; a sheet counts only when it has a row for every criterion, and partial sheets are **held out of the average** and reported as missing; **"every judge" means claimed judges only** (`judges.user_id is not null`). **Constraint that still binds any implementation:** completeness is defined by **which `scores` rows exist**, not by inspecting score values. [ADR 0002](decisions/0002-criterion-scale.md) sets the minimum score at 0, so a value of 0 cannot be read as "not scored", and [ADR 0003](decisions/0003-score-lifecycle.md) adds no per-judge submit to read instead. The database keeps the distinction — one row per judge, contestant and criterion (`supabase/migrations/0001_initial_schema.sql:51-58`) — so an unentered score has no row at all.
4. **Tie behavior on the results screen** — [ADR 0006](decisions/0006-tie-behavior.md), **Accepted**: option 3a with option 2 as the fallback ("3a then 2"). The organizer declares a tie-break criterion for the event; where that still ties, contestants **share a rank and the screen says *tied***. The one schema change this needs — a nullable tie-break criterion reference on `events`, authorized by the owner — has landed as `supabase/migrations/0003_add_events_tie_break_criterion.sql`, with the organizer's choice on the event screen. The shared rank is numbered **densely (1, 1, 2)**, decided by the owner on 2026-12-10, and that numbering is built (BELL-25). Reading the column into a ranking is built too (BELL-37): the results screen selects it and `src/lib/results.ts` passes the declared criterion to `rankContestants`.
5. **Results precision and display rounding** — [ADR 0007](decisions/0007-results-precision-and-rounding.md), **Accepted**: **A3 + B3**. Two decimal places displayed; calculations keep full precision and **ranking compares at four decimal places**. The question was two decisions and was answered as two. Its sub-choice is settled as well, by the owner on **2026-12-16**: the two decimal places are **the same rule everywhere a number appears** — every result number the organizer sees, not the contestant's total alone. The same date fixed part B's reach: the four decimal places cover **both the total and the tie-break criterion average**, as shipped in PR #22. It also settled **how an apparently-equal order is explained** — the screen **states the gap between the two contestants**, and both totals keep printing `96.60` — chosen over revealing four-place totals because *a difference between two totals is not a result number*, so the one rounding rule for score numbers survives. **The two display questions that choice implies are settled as well**, by the owner on **2026-12-17**, who took both recommendations: the gap prints at **four decimal places, subtracting the totals as the comparator saw them** — each rounded to four places, then subtracted — and it is shown **only where the two totals print identically at two decimal places**. Both are display only; neither touches ranking, and **BELL-31 has built them**, implementing that record rather than picking it.

The five questions above took **six answers, not five** — question 5 is two decisions — **and raised three further choices under question 5A**, all three now settled. In the order worth reading them:

| # | Answer needed | Decided |
|---|---|---|
| 5B | What precision decides ranking order | **B3** — four decimal places, calculations at full precision ([ADR 0007](decisions/0007-results-precision-and-rounding.md) part B) |
| 4 | What the screen shows on a tie | **3a then 2** — declared tie-break criterion, shared rank and *tied* as the fallback ([ADR 0006](decisions/0006-tie-behavior.md)) |
| 5A | How many digits the organizer sees | **A3** — two decimal places ([ADR 0007](decisions/0007-results-precision-and-rounding.md) part A) |
| 3 | When results are complete, and what a partially filled sheet counts as | **Option 4 with sub-question (b)** ([ADR 0005](decisions/0005-results-completeness.md)) |
| 3, sub-choice | Which judges count toward the expected total | **Claimed judges only** — `judges.user_id is not null` |
| 5A, sub-choice | What gets rounded — the contestant's total only, or every number a breakdown shows | **The same rule everywhere a number appears** — two decimal places on every result number shown, not the total alone (owner, 2026-12-16) |
| 5A, follow-on | How an order the printed totals do not explain is explained | **The gap between the two contestants**, not finer totals — both still print `96.60`, and the screen says one is ahead by `0.0022` (owner, 2026-12-16) |
| 5A, follow-on | What precision the gap prints at, and when the gap is shown | **Four decimal places, subtracting the totals as the comparator saw them**, and shown **only where the two totals print identically** at two decimal places (owner, 2026-12-17) — Accepted in [ADR 0007](decisions/0007-results-precision-and-rounding.md). Display only; BELL-31 implements it and may not narrow it |

5B is listed first because it decides how often a tie occurs at all, and so how much question 4 matters. That is a reading order, not the order the answers arrived in.

### Step 10's scoping: settled

**Step 10 is blocked by nothing — no ADR, and no scoping question either.** The two narrower things that were open here, neither of them an ADR option, were both answered by the owner on **2026-12-16**:

- **What gets rounded** — the sub-choice in the table above. **The same rule everywhere a number appears:** two decimal places on every result number the organizer sees, not the contestant's total alone. Step 10 implements that rule and may not narrow it.
- **Whether anything explaining such an order is built here.** A3 + B3 ranks on finer precision than it displays, so two contestants can both print `96.60` and hold ranks 1 and 2 on a real gap. Explaining that is **out of step 10's scope** and is **its own issue, BELL-31**, with step 10 shipping as its entry criterion — so it is designed against a results screen that exists rather than against a guess.

Nothing in step 10's scope is waiting on an answer, and the screen is now built to both answers: every result number it prints carries two decimal places, and it shipped without anything explaining an apparently-equal order. What is left is the follow-on issues the ADRs' Consequences name. Organizer-closed scoring was never blocked by any of this.

**What BELL-31 builds was decided after step 10 shipped, and it is not the breakdown view this section first named.** On 2026-12-16 the owner chose to **show the gap** between the two contestants — the totals keep printing `96.60` and a line says one is ahead by `0.0022` — over a per-judge breakdown and over revealing four-place totals, because a difference between two totals is not a result number and so costs nothing against the one-rule-everywhere rounding rule. No breakdown view is scheduled. **The two display questions that raised are answered** and **Accepted** in [ADR 0007](decisions/0007-results-precision-and-rounding.md), on 2026-12-17: the gap prints the difference of **the totals as the comparator saw them** at four decimal places, and it is shown **only where the two totals print identically**. **BELL-31 has since built it**, as `src/lib/result-gap.ts` and one line on the existing results screen. Accepted with them is that a pair the **tie-break criterion average** separated is told as such rather than given a gap — the code states that case rather than printing a gap of `0.0000`. **It is reachable since BELL-37**, which passes the organizer's declared criterion as `tieBreakerId`, and a test exercises it from a real ranking.

### Technical decisions

Architecture decisions are recorded as ADRs in `docs/decisions/`. **All seven are Accepted**, so all seven can be built on. Nothing may be built on a Proposed ADR; there is no Proposed ADR at present, and nothing is marked Proposed inside one either — the two display questions ADR 0007 carried that way were accepted on 2026-12-17.

1. [How the schema file should be structured](decisions/0001-schema-file-rerunnability.md) — **Accepted**: the file moves to `supabase/migrations/0001_initial_schema.sql` unchanged, and every later change is a new numbered migration (`NNNN_<short_snake_case_description>.sql`). Nothing appends to the initial file again. This clears the gate on both schema changes Phase 1 needs. The move has been performed (BELL-13), and the paths cited in these docs point at the new file.
2. [Criterion scale](decisions/0002-criterion-scale.md) — **Accepted**: 0 to the criterion's maximum, one decimal place.
3. [Score lifecycle](decisions/0003-score-lifecycle.md) — **Accepted**: autosave, no submit step, organizer closes scoring for the event.
4. [What the event room code is for](decisions/0004-event-room-code-purpose.md) — **Accepted**: stop displaying it, keep the column. No schema change, and the generation and its collision handling stay as they are.
5. [When results are complete, and what missing or partial scores do to a ranking](decisions/0005-results-completeness.md) — **Accepted**, question 3: option 4 with sub-question (b), claimed judges only. The organizer's close marks results final, row counts drive what is shown, and partial sheets are held out of the average. Its Consequences name a close-confirmation step as its own issue.
6. [Tie behavior on the results screen](decisions/0006-tie-behavior.md) — **Accepted**, question 4: option 3a with option 2 as the fallback. A per-event tie-break criterion, and a shared rank marked *tied* where that still ties. The nullable `events` column it needed is done (`supabase/migrations/0003_add_events_tie_break_criterion.sql`); the shared rank is numbered densely (1, 1, 2), decided by the owner on 2026-12-10, and that numbering is built too (BELL-25). Feeding the column into a ranking is built as well (BELL-37).
7. [Results precision and display rounding](decisions/0007-results-precision-and-rounding.md) — **Accepted**, question 5: A3 + B3. Two decimal places displayed, full-precision calculation, ranking compared at four decimal places on both the total and the tie-break average. The comparator is built (BELL-25). "What gets rounded" is settled too, amended on 2026-12-16: the same rule everywhere a number appears. The same amendment records how an apparently-equal order is explained — **the gap between the two contestants**, not finer totals — and the two display questions that choice implies are Accepted too, on 2026-12-17: four decimal places on the totals as the comparator saw them, shown only where the two totals print identically. The gap is built (BELL-31).

All three were needed by Phase 1 step 10, and 0006 depended on the ranking-precision half of 0007. **That gate is now clear**, and so is the scoping in "Step 10's scoping: settled" above; step 10 is built, and what remains is the follow-on issues each ADR's Consequences name.

If a new technical question comes up, add it here as a new ADR with **Status: Proposed** and do not build on it until the owner decides.
