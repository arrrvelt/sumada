-- The organizer's declared tie-break criterion for an event.
-- Decided by ADR 0006 (docs/decisions/0006-tie-behavior.md), option 3a with
-- option 2 as the fallback.
--
-- The owner authorized this one column and nothing else; every other schema
-- change stays ask-first under AGENTS.md. Using the column in a ranking is a
-- separate issue and nothing here reads it.

-- The composite reference below needs the pair it points at to be unique.
-- `criteria.id` is already the primary key, so (event_id, id) is unique the
-- moment id is: this constraint rejects nothing the primary key would accept,
-- it only gives the foreign key something to reference.
alter table criteria
  add constraint criteria_event_id_id_key unique (event_id, id);

-- Null means the organizer has declared no tie-break criterion. That is the
-- ordinary case, not a missing value — such an event falls straight through to
-- ADR 0006's fallback, where tied contestants share a rank and the screen says
-- tied — so the column is nullable with no default, and every event that
-- already exists starts unset without the organizer doing anything.
--
-- The reference is composite rather than a plain `references criteria(id)`
-- because the criterion has to belong to THIS event. A plain foreign key to
-- criteria(id) accepts any event's criterion, and a tie-break decided on a
-- criterion nobody at this event was scored on is not a tie-break: every
-- contestant would average 0 on it and the tie would survive anyway, silently.
-- Matching is MATCH SIMPLE, so a null tie_break_criterion_id satisfies the
-- constraint whatever events.id is, which is what keeps "unset" free.
alter table events
  add column tie_break_criterion_id uuid,
  add constraint events_tie_break_criterion_fkey
    foreign key (id, tie_break_criterion_id)
    references criteria (event_id, id)
    -- Only the criterion half is nulled; events.id is the primary key and
    -- cannot be. Deleting the declared criterion therefore clears the
    -- declaration instead of blocking the delete, and the event falls back to
    -- the shared rank.
    on delete set null (tie_break_criterion_id);

-- Declaring and clearing need no new policy, for the same reason closing
-- scoring did not (0002_add_events_scoring_closed.sql): "Organizers manage
-- their own events" already covers updating a column of an owner's own event,
-- and a judge's only policy on events is select, so nobody but the owner can
-- write this column. `supabase/tests/0003_tie_break_criterion.sql` proves that
-- against a real Postgres rather than taking it on trust.
