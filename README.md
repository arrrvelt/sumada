# Sumada

Sumada is a mobile-first event judging and tabulation app. The current Phase 1 work is building the basic online event workflow; judge scoring and organizer results are still in progress. See the project references below for current implementation and planned phases.

The project is under active development and is not finished. Features, workflows, and setup may change as the app takes shape.

## Project references

- [Tabulator plan](docs/tabulator-plan.md) — primary product scope, architecture direction, and decisions.
- [Product definition](docs/product.md) — intended workflow and current implementation.
- [Roadmap](docs/roadmap.md) — Phase 1 progress and later-phase direction.
- `AGENTS.md` — coding instructions, including Expo-specific constraints.

## Current project

- Expo and React Native app with Expo Router
- Event creation and event list backed by Supabase
- Per-judge join codes: the organizer adds a judge, gets a code for that judge alone, and the judge claims it to join the event. Each code works once and then belongs to the account that claimed it.
- An event room code, generated at event creation and stored, but not shown anywhere in the app. It is not used for joining and has no other role today. [ADR 0004](docs/decisions/0004-event-room-code-purpose.md) removed the two places it was displayed and kept the column, so it is still generated.
- Weighted score calculation and contestant ranking utilities

## Getting started

Install dependencies:

```sh
npm install
```

Start the Expo development server:

```sh
npm run start
```

The app uses Supabase. Configure the required Supabase environment values in `.env.local` before using features that connect to the backend. Never commit secrets or private keys.

## Available scripts

```sh
npm run start    # Start Expo
npm run android  # Start Expo for Android
npm run ios      # Start Expo for iOS
npm run web      # Start Expo for web
npm run lint     # Run Expo lint
npm test         # Run Jest tests
```

## Project structure

- `src/app/` — Expo Router screens and layouts
- `src/components/` — reusable UI components
- `src/lib/` — shared application and backend utilities
- `src/tabulation/` — score calculation and ranking logic
- `supabase/` — database-related project files

## License

See [LICENSE](LICENSE).
