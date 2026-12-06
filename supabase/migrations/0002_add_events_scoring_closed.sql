-- Organizer-closed scoring.
-- Spec: docs/specs/organizer-closed-scoring.md. Decided by ADR 0003.
--
-- The column and the scores policy are one logical change and ship in one
-- migration, because either half alone is meaningless: a column nothing
-- enforces is a suggestion, and a condition with no column to read does not
-- compile (ADR 0001).

-- Null means scoring is open, so every existing and future event starts open
-- without the organizer doing anything. Once set, it also answers "when did
-- judging end", which a boolean would not.
alter table events
  add column scoring_closed_at timestamptz;

-- Whether an event is still taking scores.
--
-- Security definer for the same reason as is_judge_of_event: read through the
-- events policies here and the answer would depend on whether the caller can
-- see the event row, rather than on the column. A judge who could not read
-- their event would silently look "closed" instead of erroring.
create function is_scoring_open(eid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from events
    where events.id = eid
      and events.scoring_closed_at is null
  );
$$;

-- The one policy that let a judge write scores had no time or status condition
-- at all, so it is replaced. Closing has to stop writes without hiding what is
-- already stored, and a single "for all" policy cannot do both: its using
-- clause is what postgres checks for select as well as for update and delete.
-- So reading gets its own policy with no condition, and each write operation
-- gets the closed condition.
drop policy "Judges manage their own scores" on scores;

-- Closing stops writes; it does not hide or delete anything. A judge can still
-- read the scores they entered for an event whose scoring has closed.
create policy "Judges read their own scores"
on scores
for select
to authenticated
using (
  exists (
    select 1 from judges
    where judges.id = scores.judge_id
      and judges.user_id = auth.uid()
  )
);

create policy "Judges insert their own scores"
on scores
for insert
to authenticated
with check (
  exists (
    select 1
    from judges j
    join contestants c on c.event_id = j.event_id
    join criteria cr on cr.event_id = j.event_id
    where j.id = scores.judge_id
      and j.user_id = auth.uid()
      and c.id = scores.contestant_id
      and cr.id = scores.criterion_id
      and is_scoring_open(j.event_id)
  )
);

create policy "Judges update their own scores"
on scores
for update
to authenticated
using (
  exists (
    select 1 from judges
    where judges.id = scores.judge_id
      and judges.user_id = auth.uid()
      and is_scoring_open(judges.event_id)
  )
)
with check (
  exists (
    select 1
    from judges j
    join contestants c on c.event_id = j.event_id
    join criteria cr on cr.event_id = j.event_id
    where j.id = scores.judge_id
      and j.user_id = auth.uid()
      and c.id = scores.contestant_id
      and cr.id = scores.criterion_id
      and is_scoring_open(j.event_id)
  )
);

create policy "Judges delete their own scores"
on scores
for delete
to authenticated
using (
  exists (
    select 1 from judges
    where judges.id = scores.judge_id
      and judges.user_id = auth.uid()
      and is_scoring_open(judges.event_id)
  )
);

-- Closing and reopening need no new policy. "Organizers manage their own
-- events" already covers updating this column for an owner's own event, and a
-- judge's only policy on events is select, so a judge cannot close or reopen.
