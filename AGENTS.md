This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

<!-- ======================================================================
     EVERYTHING ABOVE THIS LINE IS THE EXPO DEFAULT. Keep it verbatim so it
     can be refreshed from Expo's template. Sumada-specific rules go below.
     ====================================================================== -->

# Sumada-specific rules

Sumada is a mobile-first app for organizing judged events and calculating rankings from judges' scores. Organizers create events with criteria, contestants and judges, and judges join with a code; the organizer closes scoring for the event when judging is over, and can reopen it. The judge scoresheet and the organizer's ranked results screen are both **built, verified by code inspection and not at runtime** — nobody has walked either on a device (see `docs/product.md` for what the code does today and `docs/roadmap.md` for the current step).

## Overrides to the Expo defaults above

The Expo block above is kept verbatim so it can be refreshed. Where it conflicts with Sumada's rules, these overrides win:

- **Package manager:** this repo uses **npm** (`package-lock.json`, no `bun.lock`), so use the `npx` forms exactly as written. If a `bun.lock` ever replaces `package-lock.json`, switch every command (`npx` to `bunx`, and `eas-cli`) together; do not mix the two.
- **`npx expo install --fix` and any version-changing install need approval.** `--fix` changes installed package versions, which is a dependency change. Do not run it on your own. First run `npx expo-doctor` and report what it finds, show the proposed version changes, and wait for approval on the issue. (Installing a _new_ package with `npx expo install <package>` is also approval-gated; see "Ask first".)
- **Routing wording:** route files in `src/app/` define screens; `_layout.tsx` files define navigators (route configuration, not screens). This clarifies the Expo line above that says every file there is a screen.
- **Lint and typecheck are necessary but not sufficient.** "Done" is defined under "Definition of done" below.

## Sources of truth (read before any task)

1. `docs/tabulator-plan.md`: the primary product reference for scope and decisions. Statuses there are labeled **Confirmed**, **Current implementation**, **Verified by code inspection**, **Owner-reported progress**, **Open** and **Candidate**. Only _Confirmed_ items are settled. Never treat a _Candidate_ or _Open_ item as a requirement.
2. `docs/decisions/`: the architecture decision records, one per decision. A decision binds you only when its ADR says **Status: Accepted**; a **Proposed** ADR writes up the options and is not permission to build.
3. `docs/product.md`: code-backed implementation status. `docs/roadmap.md`: current phase and next steps. `docs/specs/`: the acceptance criteria for a specific feature. Do not duplicate their contents here.
4. The original tabulator plan attached to the Multica issue is **historical**. Its libraries, schemas and designs are not permission to build anything.
5. The repository itself. "Owner-reported progress" has not been independently verified: confirm behavior in the code before building on it, and report mismatches instead of working around them.

## Stack (fixed; do not swap)

- Expo + React Native, TypeScript, Expo Router. Check the exact SDK in `package.json` (currently SDK 58) and follow the Expo rules above.
- Local persistence: SQLite through `expo-sqlite`, used directly. **Do not use Drizzle or introduce any other ORM or query-builder layer.**
- Backend: Supabase for authentication and event data.
- Tabulation: pure TypeScript utilities with unit tests (weighted totals, averaging, ranking).

## Current phase: basic online workflow only

Phase 1 is finishing the online organizer-to-judge-to-results flow. Check `docs/roadmap.md` for the current step. Build only what the assigned issue asks, using Supabase for event and score data.

**Out of scope until the owner schedules it. Do not start, scaffold or "prepare" for any of these:**

- Offline scoring, an outbox, retry/backoff, conflict handling, or any sync system. (The local SQLite schema, including a scores table, exists but is **not** a working offline system. Do not build on it as one.)
- Local-network / hotspot hosting, mDNS, TCP/WebSocket servers, or related native permissions.
- QR joining, CSV or PDF export, extra native modules.
- Multiple rounds, alternative aggregation methods (ranking mode, trimmed mean, pass/fail), manual result overrides, judge abstention.
- Organizations, billing, localization, projector/leaderboard views, web dashboard.
- Pre-launch hardening work.

## Open decisions: never invent behavior

If an issue depends on something not settled, **stop and comment on the issue** with the options and a recommendation. Do not pick silently or hard-code an assumption.

**All six of the original decisions are now settled and binding.** Follow the ADR; do not reopen them. The numbers below keep their original positions, so a reference to a decision number stays valid:

1. **Criterion scale:** 0 to the criterion's own maximum, with one decimal place allowed ([ADR 0002](docs/decisions/0002-criterion-scale.md), Accepted). A score of 0 is legal, so an unentered score is an absent `scores` row, never a 0 — code that loads scores for tabulation must keep row presence rather than filling absent criteria with 0.
2. **Score lifecycle:** autosave with no submit step, revisable by the judge while scoring is open, and the organizer closes scoring for the whole event and can reopen it ([ADR 0003](docs/decisions/0003-score-lifecycle.md), Accepted; [spec](docs/specs/organizer-closed-scoring.md)).
3. **When results count as complete or provisional:** the organizer's close marks them **final**; row counts drive what is displayed at all times, including after the close ([ADR 0005](docs/decisions/0005-results-completeness.md), Accepted — option 4). Completeness is counted from which `scores` rows exist, never from score values, and **"every judge" means claimed judges only** (`judges.user_id is not null`).
4. **How missing or partial scores affect rankings:** a sheet counts only when it has a row for every criterion. Partial sheets are **held out of the average** and reported as missing ([ADR 0005](docs/decisions/0005-results-completeness.md), sub-question b). That filter belongs to the caller, not to the tabulation utilities. A contestant with no complete sheet is shown as "not scored yet", never as last place.
5. **Tie behavior shown to the organizer:** the organizer declares a tie-break criterion for the event; where that still ties, contestants **share a rank and the screen says *tied*** ([ADR 0006](docs/decisions/0006-tie-behavior.md), Accepted — option 3a with option 2 as the fallback). This supersedes the earlier instruction not to change or extend the optional-criterion secondary sort: the decision **extends** it with the per-event configuration it never had, and the shared-rank fallback **changes** `rankContestants`' numbering. Neither is yours to do inside another task — each needs its own issue that asks for it, with tests. The schema change the owner authorized is **done**: `events.tie_break_criterion_id`, nullable, in `supabase/migrations/0003_add_events_tie_break_criterion.sql`, and the organizer declares it on the event screen. That authorization covered **that one column**; every other schema change is still ask-first. **Passing it to `rankContestants` as `tieBreakerId` is built** (BELL-37): the results screen selects `tie_break_criterion_id` and `src/lib/results.ts` carries the declared criterion into the ranking, through the reading in `src/lib/tie-break.ts`. It changed nothing in `src/tabulation/`. The rank after a shared rank is **dense: 1, 1, 2** — the next distinct total takes the immediately following number, so 100, 95, 95, 90 ranks as 1, 2, 2, 3. The owner decided that on 2026-12-10; it is settled and binding. **The shared-rank fallback is built** (BELL-25): `rankContestants` gives contestants it cannot separate the same rank, numbers ranks densely, and marks each one `tied` so a caller can tell a shared rank from a distinct one without comparing scores itself.
6. **Display rounding, and the precision that decides ranking:** two decimal places displayed; calculations keep **full precision** and **ranking compares at four decimal places** ([ADR 0007](docs/decisions/0007-results-precision-and-rounding.md), Accepted — A3 + B3). Excluding float noise of the `1e-14` kind from placement decisions is the point of that choice. **The comparator is built** (BELL-25): `rankContestants` compares both the total and the tie-break average at four decimal places, and nothing stored or returned is rounded — display rounding is still step 10's job.

**Every decision here is settled, its sub-choices and the two display questions raised since included — nothing in this section is pending an answer.** **What gets rounded** for display is **the same rule everywhere a number appears**: two decimal places on every result number the organizer sees — the contestant's total, and equally any per-judge or per-criterion number shown beside it ([ADR 0007](docs/decisions/0007-results-precision-and-rounding.md) part A). The owner decided that on 2026-12-16; it is settled and binding, and step 10 implements it rather than narrowing it to the total.

**Explaining an order the printed totals do not** is settled too, on the same day: the screen **states the gap between the two contestants** rather than revealing finer totals. Two contestants both printing `96.60` stay printed as `96.60`, and a line says one is ahead by `0.0022`. The owner's reasoning is that this keeps the one-rule-everywhere rounding rule intact — **a difference between two totals is not a result number**, so it may carry its own precision where a score may not. That was **BELL-31**'s build and it is **done**, on the results screen that shipped — `src/lib/result-gap.ts` decides whether there is a gap to state and at what precision, and the screen renders the sentence. It replaced the **breakdown view** this section used to name, and no breakdown view is scheduled work ([ADR 0007](docs/decisions/0007-results-precision-and-rounding.md)).

**The two display questions that choice raised are settled too**, answered by the owner on 2026-12-17 and recorded as **Accepted** in [ADR 0007](docs/decisions/0007-results-precision-and-rounding.md). He took both recommendations:

- **What precision the gap prints at** — four decimal places, subtracting **the totals as the comparator saw them**: each rounded to four places, then subtracted. So the gap shown is exactly the gap that placed them, its smallest non-zero value is `0.0001`, and it can never print `0.0000` beside two different ranks. Subtracting the raw full-precision totals is the reading he turned down, because a pair either side of a four-place rounding boundary would print `0.0000` at different ranks.
- **When the gap is shown** — **only when the two totals print identically at two decimal places.** The condition keys on the printed numbers being equal, not on the raw gap being small, so it fires exactly where the screen looks arbitrary and stays quiet elsewhere. Where three or more contestants print the same total, each adjacent pair carries its own gap. Showing it beside every adjacent pair is the reading he turned down.
- **Accepted with them:** two contestants equal at four places on the total but separated by the tie-break criterion average get a statement that **the tie-break decided it**, never a gap. It was unreachable while no caller passed `tieBreakerId`; **BELL-37 wired the declared criterion in**, so it is reachable from a real ranking and covered by a test.

Neither touches ranking. BELL-31 implemented these readings rather than picking them. The one change it made to `src/tabulation/weighted.ts` was authorized by the owner on that issue and is additive: `forComparison` and `RANK_COMPARISON_DECIMALS` are exported so the gap is rounded by the function that decided the order, with no body, caller, value or return changed. That authorization was scoped to those exports — **every other change to `src/tabulation/` is still ask-first**, and `rankContestants`' semantics are not reopened by it.

Nothing here is pending an answer. That is not a reason to assume the next question: the rule at the top of this section still governs anything these decisions do not cover — raise it on the issue, do not pick it silently.

When the owner settles a new question, it is recorded as an ADR in `docs/decisions/` and `docs/tabulator-plan.md` is updated to match. Follow those files, not memory of earlier discussions.

## Rules that always apply

- **All scoring math lives in the tabulation utilities.** No scoring or ranking calculations inside screens, components or Supabase client calls. Changes to the utilities need tests covering edge cases (no sheets, partial sheets, ties, weights not summing to 100%).
- **Score logic that is not a calculation is still a pure function, and lives in `src/lib/` with tests** — score input validation in `src/lib/score-input.ts`, the scoring open/closed decision in `src/lib/scoring-window.ts`. Screens call these; they do not re-implement the rule inline.
- **Do not change existing calculation semantics** (weighted total, averaging, ranking) without an issue that explicitly asks for it.
- Criteria weight total must not exceed 100% (the setup UI enforces this; keep any new write path consistent).
- Keep routes in `src/app/` and everything else outside it.

## Ask first (comment on the issue and stop; do not guess)

- Adding, removing or upgrading a dependency, including running `npx expo install --fix` or any command that changes installed versions. If approved, install with `npx expo install`, never `npm add`, and show the resulting `package.json` and lockfile changes in the PR.
- Any change to the database schema, Supabase tables, or SQL/RLS policies. Propose the migration or policy in the PR description instead of applying it. This includes anything that changes who can read or write scores. If approved, it lands as a new numbered file in `supabase/migrations/` ([ADR 0001](docs/decisions/0001-schema-file-rerunnability.md)); never edit a migration that is already merged.
- Touching authentication, the judge join flow or join-code logic, or anything involving secrets.
- Renaming or moving top-level folders.
- Anything outside the scope of the assigned issue.
- Needing native code that Expo Go cannot run (say so; a development build is required).

## Definition of done

A task is **not done** until `npm run lint` (`expo lint`), `npm run typecheck` (`tsc --noEmit`) and `npm test` (Jest through `jest-expo`) all pass. CI runs those same three commands on every push and pull request (`.github/workflows/test.yml`), so a failure blocks the PR either way. If docs under `docs/` describe behavior you changed, update them in the same PR — including the feature's spec in `docs/specs/` if one covers it — and keep `docs/product.md` limited to what the code actually does.

## Secrets and safety

- Never commit `.env` files, keys, keystores or tokens. The app reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` from the environment (`src/lib/supabase.ts`); the repo has no `.env.example`, so if a change needs a new variable, say so on the issue and record the name only — never a value.
- Never write to or run destructive operations against production data. If you are unsure which Supabase project the environment points to, ask.
- Never push to `main`. Name branches `<type>/<issue-key>-<short-kebab-slug>`, using a lowercase issue key and a type such as `docs`, `feat`, `fix`, `refactor`, `test`, or `chore` (for example, `docs/bell-5-agents-md-guidance`).
- Never run `eas submit` or `eas update` against production. Builds and releases are done by the owner.

## Code style

- Small functions, explicit types, no `any` without a comment explaining why.
- Prefer boring, readable code over clever code. Prefer the idiomatic Expo or Supabase approach over a workaround.
- Mobile UI: large tap targets, works one-handed.
- **The app is light-mode only.** `app.json` sets `"userInterfaceStyle": "light"`, so the theme helpers in `src/hooks/use-theme.ts` and `src/constants/theme.ts` always resolve light colors. Use those helpers rather than hard-coded colors, but do not add dark-mode styling or variants as part of another task — dark mode is a roadmap candidate (`docs/tabulator-plan.md` §7), not a current capability.

## Commits and pull requests

Keep both short. A PR body is for reviewing, not teaching.

**Commit message:** one line, `<type>: <what changed>`, imperative, under ~70
characters. Add a body only when a reviewer could not otherwise tell why the
change was made — then one or two sentences. Never summarize the diff.

**PR description:** four parts, ~15 lines total.

1. **What changed** — two or three sentences.
2. **How to verify** — the exact commands, or the steps to tap through in the app.
3. **Risk** — what this could break, or "nothing outside <area>". One line.
4. **Uncertainties** — anything you guessed, could not test, or found to
   contradict the docs. Write "none" if there are none.

Then link the issue and mark each acceptance criterion pass or fail, one line
each. Do not restate the criterion.

Do not add a "Concepts used" section, do not explain Expo, React Native or
Supabase concepts, and do not list the files changed — the diff shows that.
