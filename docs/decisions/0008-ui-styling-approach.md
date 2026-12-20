# 0008. How is the UI styled?

- **Status:** Accepted — NativeWind
- **Date:** 2026-12-20 (proposed and accepted, in chat)
- **Deciders:** project owner
- **Relates to:** BELL-40 (the UI design scaffold), BELL-41; the Open decisions table in [`docs/specs/ui-design.md`](../specs/ui-design.md); `AGENTS.md`, whose "Ask first" rule makes the install that follows from this decision approval-gated, and whose code style section fixes the app as light-mode only

## Context

The UI design is about to be written. `docs/specs/ui-design.md` is an empty scaffold — the palette, the type scale, the spacing scale and every screen's layout are prompts waiting to be filled in — and how a style is expressed in code decides what that document can say. A spacing scale written for utility classes reads differently from one written as named constants in a stylesheet, so the mechanism has to be settled before the design is written against it, not after.

What the repository does today:

- **Every screen styles with React Native `StyleSheet`.** Twelve files call `StyleSheet.create`, covering all seven routes and the shared components (`src/app/(app)/index.tsx`, `src/app/create-event.tsx`, `src/app/event/[id].tsx`, `src/app/sign-in.tsx`, `src/app/judge.tsx`, `src/app/judge/[contestantId].tsx`, `src/app/results/[id].tsx`, `src/components/themed-text.tsx`, `src/components/close-scoring-confirmation.tsx`, `src/components/app-tabs.web.tsx`, `src/components/animated-icon.tsx`, `src/components/animated-icon.web.tsx`).
- **Colours already come from helpers, not from literals.** `src/constants/theme.ts` and `src/hooks/use-theme.ts` are where a screen gets a colour, and `app.json` sets `"userInterfaceStyle": "light"`, so the app is light-mode only and those helpers always resolve light values.
- **Phase 1 is code-complete and unwalked.** The judge scoresheet and the organizer results screen are built and verified by code inspection; nobody has walked either on a device (`docs/roadmap.md`). So the screens that a styling change would touch are exactly the screens whose behavior is not yet confirmed at runtime.

That last point is what makes the mechanism a decision rather than a preference: changing how twelve working-but-unverified files are styled is not free, and whatever is chosen has to carry the cost of moving them or the cost of leaving them.

## Options

### a. Stay on React Native `StyleSheet`

- **For:** no new dependency, so nothing to install, no build configuration to add, and no question about whether it runs on this project's Expo SDK. It is what all twelve files already use, so no existing screen has to be touched. The theme helpers keep working unchanged.
- **Against:** the most verbose of the three. Every spacing value, every colour and every variant is a named style object, so a design with a consistent scale is enforced only by discipline — nothing stops a screen hard-coding `padding: 13`. Shared visual language has to be hand-built as constants and components.

### b. NativeWind

- **For:** utility classes put the spacing and colour scale into the styling mechanism itself, so a design document can name a scale and a screen can only use that scale. Styles sit on the element rather than in a separate object at the bottom of the file, which shortens the distance between reading a layout and reading its spacing. The design stays expressed in the repository's own tokens rather than in a vendor's component API.
- **Against:** a new dependency and build configuration this repository does not have today, and the existing `StyleSheet` usage ends up in a mixed state until it is migrated. Both costs are named in the consequences below.

### c. A component kit — Tamagui, gluestack, or React Native Paper

- **For:** fastest route to a consistent look, because the components arrive already designed — a button, a card, an input and their states come with the library rather than being specified screen by screen.
- **Against:** the largest lock-in of the three. The design document would describe the kit's components rather than the app's own, and a later change of kit is a rewrite of every screen. It also carries the largest Expo-compatibility risk, since the kit's own support for this project's SDK, and any native code it brings, is an additional thing to establish.

## Decision

**NativeWind.** The owner chose it in chat on 2026-12-20, over staying on `StyleSheet` (option a) and over a component kit (option c).

This ADR records the direction only. It installs nothing, configures nothing and changes no code — see the consequences.

## Consequences

1. **The UI design document is written against utility classes.** The palette, type scale and spacing scale in `docs/specs/ui-design.md` are to be expressed as the tokens NativeWind resolves, not as `StyleSheet` constants. The Open decisions row for this question is now answered and points here.

2. **A dev build check is required, and this ADR does not perform it.** Before anything is installed, someone has to confirm NativeWind works on this project's Expo SDK — the `expo` major in `package.json` is 58 — and establish what running it requires of this app's build. That check is follow-on work and **has not been done**. Two constraints on whoever does it:
   - Install with the command `AGENTS.md` requires, `npx expo install <package>`, never `npm add` or another package manager. The install itself is approval-gated under "Ask first"; the owner has decided the direction here, not authorized the install.
   - Answer it against the versioned Expo docs for that major (`https://docs.expo.dev/versions/v58.0.0/`), per the `AGENTS.md` rule that Expo questions are never answered from training data. Nothing about this project's build requirements is asserted in this ADR, and nothing in it should be read as an answer to that check.

3. **Migrating the existing `StyleSheet` usage is its own issue, and is not scheduled here.** The twelve files listed in the context keep their current styling until an issue asks for the migration. Until then the repository is deliberately in a mixed state, and no task may convert a file as a side effect of other work.

4. **The theme helpers' future is not decided here.** Whether `src/constants/theme.ts` and `src/hooks/use-theme.ts` become the source of the design tokens, or are replaced by them, is a question for the migration issue. The app stays light-mode only either way: `AGENTS.md` keeps dark mode a roadmap candidate, and this decision does not change that.

5. **This ADR changes no dependency, no configuration and no code.** The only files it lands with are itself and the Open decisions row in `docs/specs/ui-design.md`.
