# 0001. Should `supabase/schema.sql` be safely rerunnable?

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** project owner
- **Relates to:** BELL-6; Phase 1 steps 9 and 10, which both add to this file

## Context

`supabase/schema.sql` is written as an append-only chronological journal rather than a description of the schema's current state:

- Tables are created without guards — `create table events (...)` and the four others at `supabase/schema.sql:4,16,29,40,51`.
- Columns are added by later blocks instead of in the original `create table`: `events.owner_id` at `:65`, and `judges.join_code` plus `judges.user_id` at `:153`.
- Policies are dropped and recreated without `if exists`: `drop policy "Judges read the event they judge" on events;` at `:248` and `drop policy "Judges manage their own scores" on scores;` at `:270`.

Two consequences follow today:

1. **It applies cleanly only to a fresh database.** Top to bottom on an empty project it works. Re-running it against a database that already has these tables fails on the first `create table`, so there is no safe "re-apply the schema" step — someone has to know which parts are new and run only those.
2. **Reading the current schema means replaying the file.** To answer "what columns does `judges` have?" or "which policies are on `scores`?" you have to read all ~290 lines in order, because later blocks supersede earlier ones.

Both get worse as the file grows, and it is about to grow twice: step 9 (judge scoresheet) and step 10 (organizer results) each need score-table and policy work.

The repository has no production deployment and no production data yet, so this is a decision about maintainability and about how the owner wants to work with Supabase — not a migration-safety emergency.

## Options

### 1. Leave it as-is

Keep appending to the single journal file.

- **For:** no work now; steps 9 and 10 stay the priority; nothing new to learn.
- **Against:** every future change makes "what is the schema right now" harder to answer, and the cost of switching later grows with the file. Still no safe re-apply.

### 2. Make it idempotent in place

Add `create table if not exists`, `drop policy if exists`, `alter table ... add column if not exists` throughout, so the one file can be re-run against any database.

- **For:** cheap, a single pass over one file; keeps one file to read; fixes the re-run failure.
- **Against:** fixes only the smaller of the two problems. The file is still a journal that must be read in order to understand the present shape, and it keeps growing. Also partly an illusion of safety: guarded statements silently skip rather than reconcile, so a table that exists with the *wrong* shape stays wrong without an error.

### 3. Split into numbered migrations plus a current-state schema

`supabase/migrations/NNNN-*.sql` for the history, one readable file for the present shape. This is standard Supabase CLI practice (`supabase migration new`, `supabase db push`).

- **For:** clearest long-term; each change is a reviewable unit tied to the issue that made it; steps 9 and 10 add new files instead of growing the journal; matches the tooling and documentation the owner is already learning.
- **Against:** the most setup now, and it introduces CLI workflow (migration history, `db push`, `db reset`) that has to be learned before the next schema change lands.
- **Cheapest route to it:** move the existing file to `supabase/migrations/0001_initial_schema.sql` unchanged and require every later change to be a new numbered file. That alone stops the journal from growing, with no rewrite; the readable current-state file can be generated later (`supabase db dump`) when someone actually needs it.

### 4. Rewrite as one declarative current-state schema

One file describing the schema as it should be now, with the drop/recreate history discarded.

- **For:** the most readable result — `judges` has its columns in its own `create table`, each policy appears once. Supabase supports this directly through declarative schemas, which generate migrations by diffing.
- **Against:** loses the in-file record of how policies evolved, though git history keeps it. Needs care to produce a file that is genuinely equivalent to replaying the journal — the rewrite is where a policy can quietly change meaning.

## Recommendation

**Option 3, entered by its cheap route:** move today's file to `supabase/migrations/0001_initial_schema.sql` as-is, and make steps 9 and 10 add their own numbered migrations. It stops the problem growing before the two changes that would grow it, costs almost nothing now, requires no rewrite that could alter a policy's meaning, and puts the project on the standard Supabase path — which has direct learning value given the project's learning goal.

If the owner would rather not add CLI workflow mid-phase, **option 2** is a reasonable "not now": it fixes the re-run failure for the price of one pass, and it does not block moving to option 3 later.

Option 4 is the most attractive end state and worth revisiting once the schema settles after Phase 1, but doing the rewrite now — while steps 9 and 10 are still changing score policies — means verifying equivalence against a moving target.

## Decision

_Pending the owner's choice._

## Consequences

To be recorded once the decision is made. Implementing the chosen option is separate work; this ADR changes no SQL.
