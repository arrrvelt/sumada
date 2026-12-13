-- Proves, against a real Postgres, that the event's tie-break criterion is a
-- database rule and not only a screen state: only the event's owner can set or
-- clear it, and it can only name a criterion of that same event
-- (docs/decisions/0006-tie-behavior.md, option 3a).
--
-- Run it against a throwaway Postgres, never against a Supabase project. From
-- the repository root:
--
--   docker run -d --rm --name sumada-rls -e POSTGRES_PASSWORD=postgres \
--     -v "${PWD}:/repo:ro" postgres:17
--   docker exec sumada-rls bash -c 'until pg_isready -U postgres; do sleep 1; done'
--   docker exec sumada-rls psql -v ON_ERROR_STOP=1 -U postgres \
--     -f /repo/supabase/tests/0003_tie_break_criterion.sql
--   docker rm -f sumada-rls
--
-- It stands in for the four pieces Supabase provides — the `authenticated`
-- role, `auth.users`, `auth.uid()` and `auth.jwt()` — then applies the real
-- migration files unchanged and asserts against them. The stub is a harness;
-- only the migrations are the product. Every assertion raises on failure, so
-- the script fails loudly rather than reporting a passing-looking log.
--
-- `set role authenticated` is what makes the policies apply at all: row-level
-- security is skipped for a table's owner, so staying the superuser that
-- created the tables would prove nothing.

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------- the harness

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (id uuid primary key);

-- Supabase reads the signed-in user out of the request's JWT claims. Here the
-- claims are a session setting, which is what lets one script act as the
-- organizer and then as a judge.
create function auth.uid() returns uuid
language sql stable as $$
  select nullif(
    current_setting('request.jwt.claims', true)::json ->> 'sub', ''
  )::uuid;
$$;

create function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb;
$$;

create function act_as(claims text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', claims, false);
end;
$$;

create function assert(condition boolean, what text) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAILED: %', what;
  end if;
  raise notice 'ok: %', what;
end;
$$;

-- ----------------------------------------- the migrations that came before it

\ir ../migrations/0001_initial_schema.sql
\ir ../migrations/0002_add_events_scoring_closed.sql

-- -------------------------------------------- an event from before the change

-- Created before 0003 is applied, so the first assertion is about a row the
-- migration found already there rather than one written under the new rules.
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),  -- organizer of event A
  ('22222222-2222-2222-2222-222222222222'),  -- judge of event A
  ('33333333-3333-3333-3333-333333333333'),  -- organizer of event B
  ('44444444-4444-4444-4444-444444444444');  -- judge of event B

insert into events (id, name, room_code, owner_id) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Event A', 'AAAAAA',
   '11111111-1111-1111-1111-111111111111');

-- ------------------------------------------------------- the migration itself

\ir ../migrations/0003_add_events_tie_break_criterion.sql

select assert(
  (select tie_break_criterion_id is null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'an event that existed before the migration has no tie-break criterion'
);

-- ------------------------------------------------------------------ fixtures

-- A second event under a different organizer, so the assertions can tell "not
-- the owner" apart from "not signed in" and can offer a criterion that belongs
-- to somebody else's event.
insert into events (id, name, room_code, owner_id) values
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'Event B', 'BBBBBB',
   '33333333-3333-3333-3333-333333333333');

insert into criteria (id, event_id, name, weight, max) values
  ('aaaaaaaa-0000-0000-0000-0000000000ca',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Talent', 50, 10),
  ('aaaaaaaa-0000-0000-0000-0000000000cb',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Poise', 50, 10),
  ('bbbbbbbb-0000-0000-0000-0000000000cb',
   'bbbbbbbb-0000-0000-0000-00000000000b', 'Talent', 100, 10);

insert into judges (id, event_id, name, join_code, user_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000da',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Judge A', 'AAJ111',
   '22222222-2222-2222-2222-222222222222'),
  ('bbbbbbbb-0000-0000-0000-0000000000db',
   'bbbbbbbb-0000-0000-0000-00000000000b', 'Judge B', 'BBJ111',
   '44444444-4444-4444-4444-444444444444');

-- ---------------------------------------------------------------- assertions

-- 1. A new event is unset too, so declaring a tie-break criterion is always
--    something the organizer did on purpose.
select assert(
  (select count(*) from events where tie_break_criterion_id is null) = 2,
  'a new event has no tie-break criterion by default'
);

-- 2. The event's organizer can declare one of their own event's criteria.
set role authenticated;
select act_as('{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}');

update events set tie_break_criterion_id = 'aaaaaaaa-0000-0000-0000-0000000000ca'
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000ca',
  'the organizer can declare a tie-break criterion for their own event'
);

-- 3. And can change it to another of that event's criteria.
update events set tie_break_criterion_id = 'aaaaaaaa-0000-0000-0000-0000000000cb'
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000cb',
  'the organizer can change which criterion breaks ties'
);

-- 4. Not even the owner can point their event at another event's criterion.
--    This is the one the schema cannot express with a plain foreign key, so it
--    is the assertion that proves the composite one is doing its job.
do $$
begin
  update events set tie_break_criterion_id = 'bbbbbbbb-0000-0000-0000-0000000000cb'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  raise exception 'FAILED: an event accepted another event''s criterion';
exception
  when foreign_key_violation then
    raise notice 'ok: the database rejected another event''s criterion - %', sqlerrm;
end;
$$;

-- 5. Nor at a criterion that does not exist at all.
do $$
begin
  update events set tie_break_criterion_id = 'cccccccc-0000-0000-0000-0000000000cc'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  raise exception 'FAILED: an event accepted a criterion that does not exist';
exception
  when foreign_key_violation then
    raise notice 'ok: the database rejected an unknown criterion - %', sqlerrm;
end;
$$;

select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000cb',
  'a rejected declaration leaves the stored one alone'
);

-- 6. A judge of the event cannot clear it. Their only policy on events is
--    select, so the update matches no row rather than raising.
select act_as('{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":false}');

update events set tie_break_criterion_id = null
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

reset role;
select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000cb',
  'a judge cannot clear the tie-break criterion'
);

-- 7. A judge cannot set it either, not even to a criterion they are scored on.
set role authenticated;
select act_as('{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":false}');

update events set tie_break_criterion_id = 'aaaaaaaa-0000-0000-0000-0000000000ca'
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

reset role;
select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000cb',
  'a judge cannot declare the tie-break criterion'
);

-- 8. Another organizer — signed in, with events of their own — cannot touch
--    somebody else's event, set or clear.
set role authenticated;
select act_as('{"sub":"33333333-3333-3333-3333-333333333333","is_anonymous":false}');

update events set tie_break_criterion_id = null
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

update events set tie_break_criterion_id = 'aaaaaaaa-0000-0000-0000-0000000000ca'
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

reset role;
select assert(
  (select tie_break_criterion_id from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a')
    = 'aaaaaaaa-0000-0000-0000-0000000000cb',
  'another organizer can neither set nor clear it on an event they do not own'
);

-- 9. The owner can clear it again, back to the ordinary unset state.
set role authenticated;
select act_as('{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}');

update events set tie_break_criterion_id = null
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

select assert(
  (select tie_break_criterion_id is null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'the organizer can clear the tie-break criterion for their own event'
);

-- 10. Deleting the declared criterion clears the declaration rather than
--     blocking the delete or leaving the event pointing at a criterion that is
--     gone. The event then falls back to the shared rank, which is the state it
--     was in before anything was declared.
update events set tie_break_criterion_id = 'aaaaaaaa-0000-0000-0000-0000000000ca'
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

delete from criteria where id = 'aaaaaaaa-0000-0000-0000-0000000000ca';

select assert(
  (select tie_break_criterion_id is null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'deleting the declared criterion clears the event''s tie-break criterion'
);

-- 11. One organizer declaring a criterion has no effect on another event.
--     Read as the superuser: organizer A has no policy that lets them see
--     event B at all, so a check made as them could not tell an untouched row
--     apart from a row it cannot read.
reset role;
select assert(
  (select tie_break_criterion_id is null from events
   where id = 'bbbbbbbb-0000-0000-0000-00000000000b'),
  'declaring one event''s tie-break criterion leaves another event unset'
);

\echo 'All tie-break criterion assertions passed.'
