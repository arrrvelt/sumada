# 0004. What is the event room code for?

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** project owner
- **Relates to:** BELL-11; `docs/tabulator-plan.md` §6, which records the room code's current role as open

## Context

Every event carries a `room_code`: `room_code text unique not null` on `events` (`supabase/schema.sql:6`). It is generated when the event is created (`src/app/create-event.tsx:21`) and displayed to the organizer twice — in the event list (`src/app/(app)/index.tsx:49`) and on the event screen (`src/app/event/[id].tsx:178`), both labelled "Room code".

Nothing reads it. No code path uses the room code to join an event, to look one up, or to authorize anyone. Judges join with their own personal `join_code` instead: the organizer generates a per-judge code when adding a judge (`src/app/event/[id].tsx:145`), and the judge enters it on the judge screen, which calls the `claim_judge` RPC (`src/app/judge.tsx:28`). That function sets `judges.user_id` to the caller only when the code matches an unclaimed judge (`supabase/schema.sql:157`), so each code works once and then belongs to that account.

The owner's account of the history: the room code was originally intended for "room tagging" — identifying which room an event is running in — and has ended up decorative. The code confirms the decoration. So this is a question about intent, not a bug: either the room code has a job, or it should stop looking like it has one.

The cost of leaving it ambiguous is small but real. A field labelled "Room code," shown on the same screen as the per-judge join codes, reads like the code a judge would use to join. An organizer who reads it out at an event hands judges a code that cannot work.

## Options

### 1. Keep it as an organizer-facing label

Document it honestly as what it already is: a short, human-readable identifier for telling events apart or referring to one out loud. It keeps being generated and displayed.

- **For:** no code change at all — only the docs change. Keeps a short identifier that is easier to say than a UUID, which is useful when two events share a name.
- **Against:** leaves the label on screen next to the judges list, where it still invites the "is this the join code?" mistake. Honest documentation fixes the docs, not the screen. Also, the identifier is randomly generated and carries no meaning, so in practice organizers are unlikely to refer to an event by it.

### 2. Stop displaying it, keep the column

Remove the two "Room code" lines from the event list and the event screen. The column stays on `events`, still generated.

- **For:** removes the decoration that implies a feature that does not exist, and with it the mix-up risk — at the cost of deleting two lines of UI. No schema change, so it is not gated on ADR 0001. The column stays available if a use appears, and nothing is thrown away.
- **Against:** the column becomes unused and invisible, which is its own small confusion for whoever reads the schema next — that is what the docs are for. The organizer loses the short identifier for distinguishing same-named events.

### 3. Remove it entirely

Drop the display, the generation, and the column.

- **For:** the cleanest model. Nothing unused in the schema and nothing unexplained on screen.
- **Against:** this is the only option that costs a schema change — dropping a `not null unique` column — so **it is the only option gated on ADR 0001**, which is still Proposed. It also throws away a ready-made unique short identifier that would have to be reinvented if option 4 is ever chosen.

### 4. Promote it to a real feature later

Give the room code a job in a later phase — self-service judge joining with one shared event code, or a spectator/results lookup.

- **For:** uses what already exists, including its `unique not null` constraint; a single shared code is less for an organizer to distribute than one code per judge.
- **Against:** honestly, a shared join code partly conflicts with the per-judge model already built — per-judge codes are what tie a score to a named judge and what `claim_judge` and the scores RLS policy depend on. A shared code would need its own answer for who the joining person is. A spectator lookup conflicts less, but exposes event data to anyone holding the code, which is a security decision, not a labelling one. Either way this is later-phase work, not Phase 1, and choosing it now would mean keeping the decoration in place for an unscheduled feature.

## Recommendation

**Option 2, with option 1 as the acceptable alternative.** Both cost nothing now and neither forecloses anything — the column survives in both, so option 4 stays available if the owner ever wants it.

Option 2 is preferred because the room code's only current effect on anyone is implying a join feature that does not exist, on the same screen where the real join codes live. Removing two lines of display removes that effect, and it does not remove the data. Option 1 is reasonable if the owner actually uses the code to tell events apart out loud; in that case the label should at least say something other than "Room code", so it does not read as a code that lets someone in.

Option 3 is the only option requiring a schema change, so it is the only one that has to wait for ADR 0001. It is worth revisiting after Phase 1, once it is clear whether a short event identifier was ever wanted — by then the schema structure will be settled and dropping a column will be cheap.

## Decision

_Pending the owner's choice._

## Consequences

To be recorded once the decision is made. This ADR changes no code, no SQL and no screens.
