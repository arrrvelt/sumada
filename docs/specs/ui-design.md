# UI design

- **Status:** Empty scaffold (BELL-40). Nothing here is designed yet — every section below is the owner's to fill in.
- **Date:** 2026-12-20
- **Decided by:** [ADR 0008](../decisions/0008-ui-styling-approach.md) settles how the UI is styled. The rest of the design is unwritten and no other ADR covers it; record each further choice as one when it is made.

## Purpose and scope

_What this document covers, and which parts of the app it does not._

## Design principles

_The rules a screen is judged against when there is a choice to make._

## Visual language

### Colour

_The palette and where each colour is used._

### Typography

_The type scale and which role each size and weight plays._

### Spacing

_The spacing scale and how it is applied._

### Iconography

_Which icons are used and where they come from._

### Elevation

_How surfaces are separated from one another._

## Components

_The reusable pieces the screens are built from, and what each one is responsible for._

## Screens

_One subsection per route that exists in `src/app/` today. Describe the layout of each._

### Organizer event list — `src/app/(app)/index.tsx`

_Layout of this screen._

### Event creation — `src/app/create-event.tsx`

_Layout of this screen._

### Event detail — `src/app/event/[id].tsx`

_Layout of this screen._

### Sign in and judge join — `src/app/sign-in.tsx`

_Layout of this screen._

### Judge contestant list — `src/app/judge.tsx`

_Layout of this screen, including the join-code entry it shows before a judge has joined._

### Judge scoresheet — `src/app/judge/[contestantId].tsx`

_Layout of this screen._

### Organizer results — `src/app/results/[id].tsx`

_Layout of this screen._

## Navigation and layout

_How a person moves between the screens above, and what the navigators in `src/app/_layout.tsx` and `src/app/(app)/_layout.tsx` present._

## States

### Loading

_What a screen shows while it is waiting for data._

### Empty

_What a screen shows when there is nothing to list._

### Error

_What a screen shows when a request fails._

### Read-only — scoring closed

_What the judge scoresheet shows once the organizer has closed scoring ([spec](organizer-closed-scoring.md))._

## Accessibility

_What every screen has to meet._

## Open decisions

_Questions this design raises, answered and unanswered alike. One row each, with the Status column carrying which it is; no recommendations here._

| Question | Status |
| --- | --- |
| How is the UI styled? | **Decided — NativeWind**, by the owner on 2026-12-20 ([ADR 0008](../decisions/0008-ui-styling-approach.md)). Needs a dev build check confirming it works on this project's Expo SDK; that check has not been done. |

## Out of scope

_What this design deliberately does not cover._
