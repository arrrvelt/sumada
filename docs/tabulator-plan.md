# Sumada (Tabulator): Product Plan and Decisions

Sumada is a mobile-first app for organizing judged events and calculating rankings from judges' scores. The immediate goal is to finish and prove the basic online event workflow. Offline scoring and sync, pre-launch hardening, and broader roadmap ideas follow later.

This is the primary project reference for product scope and decisions. `docs/product.md` summarizes code-backed implementation status, `docs/roadmap.md` gives a short phase overview, and `AGENTS.md` contains coding instructions. The original tabulator plan remains attached to the Multica issue as historical source material.

Decision labels used below:

- **Confirmed** — explicitly clarified by the owner.
- **Current implementation** — visible in the repository; it may not yet complete the intended workflow.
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

- **Organizer:** signs in, creates and lists events, and manages criteria, contestants, and judge invitations in the current app.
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

The event screen collects criterion names, weights, and maximum values. It displays whether total weight reaches 100% and prevents adding a criterion that would take the total above 100%. The utilities and setup UI do not define the complete event scoring lifecycle.

### Phase 1 direction

The Phase 1 goal includes judge score entry and organizer results with ranking. Weighted scoring is the current calculation approach. The detailed rules below remain **open** until agreed and reflected in the working flow:

- **Criterion scale:** the current UI has a maximum score. Decide whether minimum values, fractional increments, or other scale rules are needed for the basic workflow.
- **Score editing and submission:** define draft, submit, revision, and whether a submitted score can be changed.
- **Completeness:** define when results are provisional and when the organizer can treat them as complete.
- **Missing or partial scores:** decide whether to calculate from scores received or wait for every active judge and contestant. The utility averages the sheets it receives; that is calculation behavior, not a settled event policy.
- **Tie handling:** confirm the intended tie-break behavior and what happens when scores remain tied. The current utility applies the optional criterion as a secondary sort value.
- **Precision and display:** decide display rounding when the results screen is built; do not assume rounding rules from the older plan.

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

### Current evidence and owner report

- Supabase authentication and event data access are present in the app.
- **Judges join with their own personal join code, not the event room code.** Each judge row carries a unique `join_code` (`supabase/schema.sql:154`). The organizer generates it when adding a judge on the event screen (`src/app/event/[id].tsx:145`) and sees each judge's code and joined state there. The judge enters that code on the judge screen, which calls the `claim_judge` RPC (`src/app/judge.tsx:28`). That function is `security definer` and sets `judges.user_id` to the caller only when the code matches a judge that nobody has claimed yet (`supabase/schema.sql:157`), so a code works once and then belongs to that account.
- **The event `room_code` is not part of joining.** It is generated when the event is created (`src/app/create-event.tsx:21`) and displayed to the organizer in the event list (`src/app/(app)/index.tsx:49`) and on the event screen (`src/app/event/[id].tsx:178`). No code path reads it to join an event or to authorize anyone. Its only current role is being shown to the organizer; whether it should have a further role is **open** and no future use has been decided.
- The owner reports that the SQL policy was checked during Phase 1 steps 1–8. This is owner-reported progress; this plan does not claim an independent policy audit.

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

### Remaining Phase 1 work, per owner-reported progress

- **Step 9:** complete the judge scoresheet and its score entry flow.
- **Step 10:** complete organizer results and ranking; this is reported as the final Phase 1 step.

Steps 1–8, including the Expo SDK 58 upgrade and SQL policy review, are reported complete by the owner. Verify completed behavior in the repository and app; this plan records the report without treating it as independent verification.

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
| 1. Basic online workflow | Complete a usable organizer, judge, and results flow. | In progress. Steps 1–8 — the organizer and judge screens, the Expo SDK 58 upgrade, and the SQL policy review — are owner-reported complete. Remaining: judge scoresheet (step 9), then organizer results and ranking (step 10). |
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

### Open for the Phase 1 scoring flow

1. What minimum and increment rules, if any, should criteria support?
2. What is the score draft/submission/revision lifecycle?
3. When are results complete, and how should missing or partial scores affect rankings?
4. What tie behavior should the organizer results screen show?
5. How should results be rounded for display?

These questions do not prevent the current documented direction. Resolve them when the relevant Phase 1 behavior is designed; record the answer here and update the product and roadmap summaries as needed.

### Open technical decisions

Architecture decisions are recorded as ADRs in `docs/decisions/`. Anything with **Status: Proposed** is not settled; do not build on it.

1. [How `supabase/schema.sql` should be structured](decisions/0001-schema-file-rerunnability.md) — whether it stays an append-only journal, becomes idempotent, moves to numbered migrations, or is rewritten as a current-state schema. **Proposed**; awaiting the owner's choice.
