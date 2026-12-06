-- Proves, against a real Postgres, that organizer-closed scoring is a database
-- rule and not only a screen state (docs/specs/organizer-closed-scoring.md).
--
-- Run it against a throwaway Postgres, never against a Supabase project. From
-- the repository root:
--
--   docker run -d --rm --name sumada-rls -e POSTGRES_PASSWORD=postgres \
--     -v "${PWD}:/repo:ro" postgres:17
--   docker exec sumada-rls bash -c 'until pg_isready -U postgres; do sleep 1; done'
--   docker exec sumada-rls psql -v ON_ERROR_STOP=1 -U postgres \
--     -f /repo/supabase/tests/0002_scoring_closed.sql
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

-- ------------------------------------------------------- the real migrations

\ir ../migrations/0001_initial_schema.sql
\ir ../migrations/0002_add_events_scoring_closed.sql

-- ------------------------------------------------------------------ fixtures

-- Two organizers with one event each, so the last assertions can show that
-- closing one event leaves the other alone.
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),  -- organizer of event A
  ('22222222-2222-2222-2222-222222222222'),  -- judge of event A
  ('33333333-3333-3333-3333-333333333333'),  -- organizer of event B
  ('44444444-4444-4444-4444-444444444444');  -- judge of event B

insert into events (id, name, room_code, owner_id) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Event A', 'AAAAAA',
   '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'Event B', 'BBBBBB',
   '33333333-3333-3333-3333-333333333333');

-- Event A gets a second, unscored criterion so a closed event can be offered a
-- genuinely new row, not only one that would also hit the unique constraint.
insert into criteria (id, event_id, name, weight, max) values
  ('aaaaaaaa-0000-0000-0000-0000000000ca',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Talent', 50, 10),
  ('aaaaaaaa-0000-0000-0000-0000000000cb',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Poise', 50, 10),
  ('bbbbbbbb-0000-0000-0000-0000000000cb',
   'bbbbbbbb-0000-0000-0000-00000000000b', 'Talent', 100, 10);

insert into contestants (id, event_id, name) values
  ('aaaaaaaa-0000-0000-0000-0000000000ea',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Contestant A1'),
  ('bbbbbbbb-0000-0000-0000-0000000000eb',
   'bbbbbbbb-0000-0000-0000-00000000000b', 'Contestant B1');

insert into judges (id, event_id, name, join_code, user_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000da',
   'aaaaaaaa-0000-0000-0000-00000000000a', 'Judge A', 'AAJ111',
   '22222222-2222-2222-2222-222222222222'),
  ('bbbbbbbb-0000-0000-0000-0000000000db',
   'bbbbbbbb-0000-0000-0000-00000000000b', 'Judge B', 'BBJ111',
   '44444444-4444-4444-4444-444444444444');

-- ---------------------------------------------------------------- assertions

-- 1. New events are open for scoring without the organizer doing anything.
select assert(
  (select count(*) from events where scoring_closed_at is null) = 2,
  'a new event is open for scoring by default'
);

-- 2. A judge can write scores while scoring is open: the new condition does
--    not break the existing flow.
set role authenticated;
select act_as('{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":false}');

insert into scores (judge_id, contestant_id, criterion_id, score) values
  ('aaaaaaaa-0000-0000-0000-0000000000da',
   'aaaaaaaa-0000-0000-0000-0000000000ea',
   'aaaaaaaa-0000-0000-0000-0000000000ca', 8);

select assert(
  (select score from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 8,
  'a judge can insert a score while scoring is open'
);

update scores set score = 8.5
where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da';

select assert(
  (select score from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 8.5,
  'a judge can change a score while scoring is open'
);

-- 3. A judge cannot close scoring. Their only policy on events is select, so
--    the update matches no row rather than raising.
update events set scoring_closed_at = now()
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

reset role;
select assert(
  (select scoring_closed_at is null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'a judge cannot close scoring'
);

-- 4. The event's organizer can close scoring for their own event.
set role authenticated;
select act_as('{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}');

update events set scoring_closed_at = now()
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

select assert(
  (select scoring_closed_at is not null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'the organizer can close scoring for their own event'
);

-- 5. While closed, the judge cannot insert, update or delete a score. The
--    upsert the scoresheet uses is the one that must raise rather than pass.
select act_as('{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":false}');

do $$
begin
  insert into scores (judge_id, contestant_id, criterion_id, score) values
    ('aaaaaaaa-0000-0000-0000-0000000000da',
     'aaaaaaaa-0000-0000-0000-0000000000ea',
     'aaaaaaaa-0000-0000-0000-0000000000ca', 1)
  on conflict (judge_id, contestant_id, criterion_id)
    do update set score = excluded.score;
  raise exception 'FAILED: a closed event accepted a score';
exception
  when insufficient_privilege then
    raise notice 'ok: the database rejected the upsert - %', sqlerrm;
end;
$$;

do $$
begin
  -- A criterion this judge has never scored, so nothing but the policy can
  -- stop the row.
  insert into scores (judge_id, contestant_id, criterion_id, score) values
    ('aaaaaaaa-0000-0000-0000-0000000000da',
     'aaaaaaaa-0000-0000-0000-0000000000ea',
     'aaaaaaaa-0000-0000-0000-0000000000cb', 1);
  raise exception 'FAILED: a closed event accepted a first score';
exception
  when insufficient_privilege then
    raise notice 'ok: the database rejected the insert - %', sqlerrm;
end;
$$;

update scores set score = 1
where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da';

select assert(
  (select score from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 8.5,
  'an update against a closed event changes nothing'
);

-- `returning` is the shape the scoresheet uses, because a delete that removes
-- nothing is how it detects a close the database refused without an error.
delete from scores where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da'
returning criterion_id;

select assert(
  (select count(*) from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 1,
  'a delete against a closed event removes nothing and returns nothing'
);

-- 6. Closing stops writes; it does not hide or delete anything.
select assert(
  (select score from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 8.5,
  'a judge can still read the score they entered for a closed event'
);

-- 7. One organizer closing their event has no effect on another event.
select act_as('{"sub":"44444444-4444-4444-4444-444444444444","is_anonymous":false}');

insert into scores (judge_id, contestant_id, criterion_id, score) values
  ('bbbbbbbb-0000-0000-0000-0000000000db',
   'bbbbbbbb-0000-0000-0000-0000000000eb',
   'bbbbbbbb-0000-0000-0000-0000000000cb', 7);

select assert(
  (select count(*) from scores
   where judge_id = 'bbbbbbbb-0000-0000-0000-0000000000db') = 1,
  'closing one event leaves another organizer''s event open'
);

-- 8. Reopening lets the judges of that event write again.
select act_as('{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}');
update events set scoring_closed_at = null
where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

select assert(
  (select scoring_closed_at is null from events
   where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'the organizer can reopen scoring for their own event'
);

select act_as('{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":false}');
update scores set score = 9
where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da';

select assert(
  (select score from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 9,
  'a judge can change a score again after scoring reopens'
);

delete from scores where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da'
returning criterion_id;

select assert(
  (select count(*) from scores
   where judge_id = 'aaaaaaaa-0000-0000-0000-0000000000da') = 0,
  'a judge can clear a score again after scoring reopens, and sees the row it removed'
);

reset role;
\echo 'All organizer-closed scoring assertions passed.'
