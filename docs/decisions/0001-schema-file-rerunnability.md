# 0001. Should `supabase/migrations/0001_initial_schema.sql` be safely rerunnable?

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** project owner
- **Relates to:** BELL-6, BELL-12; Phase 1 steps 9 and 10, which both add to this file; [the organizer-closed scoring spec](../specs/organizer-closed-scoring.md), which was blocked on this

## Context

`supabase/migrations/0001_initial_schema.sql` is written as an append-only chronological journal rather than a description of the schema's current state:

- Tables are created without guards — `create table events (...)` and the four others at `supabase/migrations/0001_initial_schema.sql:4,16,29,40,51`.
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

**Option 3, entered by its cheap route.** The owner accepted the recommendation:

1. **`supabase/schema.sql` moves to `supabase/migrations/0001_initial_schema.sql`, unchanged.** No guard clauses added, no statements rewritten, no policies touched, no reordering. The move is a `git mv` and nothing else. That is the point of the cheap route: nothing is edited, so no policy can quietly change meaning in the move, and the file that has already been reviewed stays the file that was reviewed.
2. **Every later schema change is a new numbered migration file.** Nothing appends to `0001_initial_schema.sql` again, ever — not a column, not a policy, not a grant. The journal stops growing here.
3. **A readable current-state schema is not required now.** When someone actually needs one, it can be generated with `supabase db dump` rather than maintained by hand. Option 4's declarative rewrite remains worth revisiting once the schema settles after Phase 1.

### Naming convention for later migrations

So the next person does not have to invent one:

- `supabase/migrations/NNNN_<short_snake_case_description>.sql`
- `NNNN` is a four-digit, zero-padded sequence continuing from `0001`: the next file is `0002_...`, then `0003_...`. Increment by one; never renumber or reuse a number, and never renumber `0001_initial_schema.sql`.
- The description says what the migration does, not which issue asked for it — `0002_add_events_scoring_closed.sql`, not `0002_bell_14.sql`.
- One migration per logical change. A change that needs both a column and a policy condition — organizer-closed scoring, for example — is one migration, because the two halves are meaningless apart.

If the owner later adopts `supabase migration new`, that command generates a timestamp prefix (`20261205120000_name.sql`) instead of a sequence number. Timestamps sort after `0001`, so mixing the two is safe as long as nothing renumbers the initial file; note that whether the Supabase CLI accepts a four-digit version alongside timestamped ones has not been tested against the CLI here.

## Consequences

1. **The two Phase 1 schema changes that were waiting on this are unblocked.** The new state on `events` for organizer-closed scoring, and the matching condition on the "Judges manage their own scores" policy (`supabase/migrations/0001_initial_schema.sql:272-294`), can now be written. Both land together in one new numbered migration, not as an edit to the initial file. [The organizer-closed scoring spec](../specs/organizer-closed-scoring.md) records that this gate is cleared.

2. **Performing the move is separate build work, not part of this ADR.** No file is moved by this decision. The follow-up that does it should expect to update documentation as well as the repository:

   - Every document that names `supabase/schema.sql` by path needs the new path: `docs/tabulator-plan.md`, `docs/product.md`, `docs/roadmap.md`, `docs/specs/organizer-closed-scoring.md`, and ADRs 0001 through 0004 — including this one.
   - **Line-number citations throughout the docs will shift**, because the content moves into a file of the same length but under a different name, and later migrations will no longer extend it. Citations like `supabase/migrations/0001_initial_schema.sql:272-294` stay valid as line numbers within the moved file, but any citation written after a later migration lands must point at the right file. Treat the citation sweep as part of the move, not as a cleanup for later.

3. **"Re-apply the schema" still is not a step, and that is fine.** The cheap route does not make the initial file idempotent, so re-running it against an existing database still fails on the first `create table`. What it fixes is the growth: from here, applying new changes means applying the new migrations, which is what the Supabase CLI does.

4. **Reading the current schema still means replaying files**, until someone generates a dump. That is the deferred half of option 3, accepted deliberately: it costs nothing to defer and nothing to do later.

5. **This ADR changes no SQL and moves no file.**

6. **The move has since been performed (BELL-13).** The file now lives at `supabase/migrations/0001_initial_schema.sql`, moved with `git mv` and byte-for-byte unchanged, and the paths cited across the docs point at it.
