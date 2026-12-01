# Sumada product definition

The current product scope and decision record are maintained in [the Tabulator plan](tabulator-plan.md). This page is a concise, code-backed summary of the product and implementation state.

## Purpose

Sumada is a mobile-first app for organizing judged events and tabulating weighted scores. An organizer prepares an event and its judging inputs; judges join the event and score contestants; the organizer reviews the resulting rankings.

The immediate goal is a basic, working online Phase 1. Offline sync and broader roadmap capabilities come later, after the basic workflow is proven.

## Users and workflow

- **Organizer:** creates an event, configures criteria, contestants, and judge invitations, then reviews results.
- **Judge:** joins an event with a code and submits scores for contestants.

The judge scoresheet and organizer results screen are still being built. Do not describe the complete workflow as implemented until those screens and their data flows are in place.

## Current implementation

Repository evidence:

- Expo / React Native app using Expo Router.
- Supabase authentication and event-related data access.
- Organizer event listing and creation.
- Event screen UI and Supabase calls for criteria, contestants, judges, and judge join codes.
- Judge code joining; the current judge screen identifies the scoresheet as a future step.
- Pure TypeScript weighted score, contestant average, and ranking utilities, with tests.
- `expo-sqlite` initializes local tables, including a scores table. The schema alone does not establish a working score-entry flow or offline synchronization.

Owner-reported Phase 1 progress (from the project update, not independently verified by source inspection): steps 1–8 are complete, including the Expo SDK 58 upgrade and SQL policy review; step 9, the judge scoresheet, is in progress; step 10, organizer results and ranking, is the final Phase 1 step. Keep this progress distinct from repository evidence until each flow is implemented and confirmed.

## Persistence direction

Use SQLite through `expo-sqlite` for local persistence. Supabase remains the current backend. Drizzle was an earlier recommendation in the attached planning document and is not part of the chosen architecture. Offline synchronization is later-phase work, not a requirement for the basic Phase 1 workflow.

## Product rules to confirm during Phase 1

The repository provides some starting behavior but does not settle all product rules:

- Criteria currently expose a weight and maximum score in the event UI. Minimum values, increments, and supported scale formats are not evident.
- The ranking utility averages the sheets it receives, skips contestants with no sheets, and supports an optional criterion tie-breaker. The product still needs to define when results are complete and how partial or missing judge scores affect final results.
- Score editing, submission/locking, and finalization rules are not established by the current screens reviewed.

Use the current code as evidence for existing behavior. Record any agreed policy here when it is decided; do not infer it from the old plan alone.
