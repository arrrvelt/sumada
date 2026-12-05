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

Sumada is a mobile-first app for organizing judged events and calculating rankings from judges' scores. Organizers create events with criteria, contestants and judges, and judges join with a code. The judge scoresheet and the organizer's ranked results screen are **planned and not yet built** (see `docs/product.md` for what the code does today and `docs/roadmap.md` for the current step).

## Overrides to the Expo defaults above

The Expo block above is kept verbatim so it can be refreshed. Where it conflicts with Sumada's rules, these overrides win:

- **Package manager:** this repo uses **npm** (`package-lock.json`, no `bun.lock`), so use the `npx` forms exactly as written. If a `bun.lock` ever replaces `package-lock.json`, switch every command (`npx` to `bunx`, and `eas-cli`) together; do not mix the two.
- **`npx expo install --fix` and any version-changing install need approval.** `--fix` changes installed package versions, which is a dependency change. Do not run it on your own. First run `npx expo-doctor` and report what it finds, show the proposed version changes, and wait for approval on the issue. (Installing a _new_ package with `npx expo install <package>` is also approval-gated; see "Ask first".)
- **Routing wording:** route files in `src/app/` define screens; `_layout.tsx` files define navigators (route configuration, not screens). This clarifies the Expo line above that says every file there is a screen.
- **Lint and typecheck are necessary but not sufficient.** "Done" is defined under "Definition of done" below.

## Sources of truth (read before any task)

1. `docs/tabulator-plan.md`: the primary product reference for scope and decisions. Statuses there are labeled **Confirmed**, **Current implementation**, **Owner-reported progress**, **Open** and **Candidate**. Only _Confirmed_ items are settled. Never treat a _Candidate_ or _Open_ item as a requirement.
2. `docs/product.md`: code-backed implementation status. `docs/roadmap.md`: current phase and next steps. Do not duplicate their contents here.
3. The original tabulator plan attached to the Multica issue is **historical**. Its libraries, schemas and designs are not permission to build anything.
4. The repository itself. "Owner-reported progress" has not been independently verified: confirm behavior in the code before building on it, and report mismatches instead of working around them.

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

These are not settled. If an issue depends on one, **stop and comment on the issue** with the options and a recommendation. Do not pick silently or hard-code an assumption.

1. Criterion scale rules (minimums, increments beyond the current maximum score).
2. Score lifecycle: draft, submit, revise, and whether submitted scores can change.
3. When results count as complete or provisional.
4. How missing or partial scores affect rankings.
5. Tie behavior shown to the organizer. (The utility currently uses an optional criterion average as a secondary sort; do not change that or extend it.)
6. Display rounding. Do not add rounding rules; keep full precision in calculations.

When the owner settles one, they will record it in `docs/tabulator-plan.md`. Follow that file, not memory of earlier discussions.

## Rules that always apply

- **All scoring math lives in the tabulation utilities.** No scoring or ranking calculations inside screens, components or Supabase client calls. Changes to the utilities need tests covering edge cases (no sheets, partial sheets, ties, weights not summing to 100%).
- **Do not change existing calculation semantics** (weighted total, averaging, ranking) without an issue that explicitly asks for it.
- Criteria weight total must not exceed 100% (the setup UI enforces this; keep any new write path consistent).
- Keep routes in `src/app/` and everything else outside it.

## Ask first (comment on the issue and stop; do not guess)

- Adding, removing or upgrading a dependency, including running `npx expo install --fix` or any command that changes installed versions. If approved, install with `npx expo install`, never `npm add`, and show the resulting `package.json` and lockfile changes in the PR.
- Any change to the database schema, Supabase tables, or SQL/RLS policies. Propose the migration or policy in the PR description instead of applying it. This includes anything that changes who can read or write scores.
- Touching authentication, the judge join flow or join-code logic, or anything involving secrets.
- Renaming or moving top-level folders.
- Anything outside the scope of the assigned issue.
- Needing native code that Expo Go cannot run (say so; a development build is required).

## Definition of done

A task is **not done** until `npx expo lint`, `npx tsc --noEmit` and the tests for anything you touched all pass. If docs under `docs/` describe behavior you changed, update them in the same PR, and keep `docs/product.md` limited to what the code actually does.

## Secrets and safety

- Never commit `.env` files, keys, keystores or tokens. Use `.env.example` for variable names only.
- Never write to or run destructive operations against production data. If you are unsure which Supabase project the environment points to, ask.
- Never push to `main`. Name branches `<type>/<issue-key>-<short-kebab-slug>`, using a lowercase issue key and a type such as `docs`, `feat`, `fix`, `refactor`, `test`, or `chore` (for example, `docs/bell-5-agents-md-guidance`).
- Never run `eas submit` or `eas update` against production. Builds and releases are done by the owner.

## Code style

- Small functions, explicit types, no `any` without a comment explaining why.
- Prefer boring, readable code over clever code. Prefer the idiomatic Expo or Supabase approach over a workaround.
- Mobile UI: large tap targets, works one-handed.
- **The app is light-mode only.** `app.json` sets `"userInterfaceStyle": "light"`, so the theme helpers in `src/hooks/use-theme.ts` and `src/constants/theme.ts` always resolve light colors. Use those helpers rather than hard-coded colors, but do not add dark-mode styling or variants as part of another task — dark mode is a roadmap candidate (`docs/tabulator-plan.md` §7), not a current capability.

## Learning goal

The project owner is learning Expo and Supabase while building this. In every PR description, include a short **"Concepts used"** section: name each Expo, React Native or Supabase concept the change relies on (for example "RLS policy", "expo-sqlite", "Expo Router layout") and explain it in two or three plain sentences, and say why you chose that approach.

## Pull request format

1. **What changed** (a few sentences)
2. **How to verify** (commands, or manual steps in the app)
3. **Concepts used** (see above)
4. **Uncertainties** (anything you guessed, could not test, or found to contradict the docs)
5. Link the issue and confirm the acceptance criteria one by one.
