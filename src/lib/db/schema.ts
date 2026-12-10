/**
 * One schema for every driver. Plain Postgres SQL that PGlite also runs.
 *
 * Rules the schema encodes:
 * - Every derived record points at the reflection that produced it (provenance).
 * - Model output lands as review_status = 'proposed'. Only 'accepted' records
 *   are retrieved into future sessions (PRD FR-07).
 * - Hypotheses are never edited in place. A revision is a new row that
 *   supersedes the old one, so earlier versions stay readable.
 * - Concepts, relations, hypotheses and claims record when they entered and
 *   left accepted memory (accepted_at, superseded_at), so the lab can say
 *   what it held on a given date (ADR 0006).
 * - Messages hold only what was said. What the agent later made of them lives
 *   in reflections, so the two can't be confused.
 */
export const SCHEMA_VERSION = 4;

export const SCHEMA = /* sql */ `
create table if not exists meta (
  key text primary key,
  value jsonb not null
);

create table if not exists questions (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  text text not null,
  origin text not null check (origin in ('founding', 'user', 'agent')),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text,
  proposed_resolution text,
  session_id int,
  reflection_id int,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id serial primary key,
  title text not null,
  focus_question_id int references questions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id serial primary key,
  session_id int not null references sessions(id) on delete cascade,
  role text not null check (role in ('user', 'agent')),
  content text not null,
  provider text,
  model text,
  context_refs jsonb not null default '[]',
  stop_reason text,
  usage jsonb,
  created_at timestamptz not null default now()
);

create table if not exists reflections (
  id serial primary key,
  session_id int references sessions(id) on delete cascade,
  message_id int references messages(id) on delete set null,
  kind text not null check (kind in ('extraction', 'consolidation')),
  summary text not null,
  provider text not null,
  model text not null,
  output jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists concepts (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  slug text not null unique,
  name text not null,
  description text not null,
  mentions int not null default 1,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists relations (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  source_ref text not null,
  target_ref text not null,
  relation text not null,
  rationale text,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source_ref, target_ref, relation)
);

create table if not exists hypotheses (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  lineage_id int,
  version int not null default 1,
  statement text not null,
  rationale text,
  confidence real not null,
  stance text not null default 'proposed' check (stance in ('proposed', 'supported', 'challenged', 'retired')),
  source text not null check (source in ('user', 'agent')),
  -- candidate: a proposed revision waiting for review; the previous version stays current.
  status text not null default 'current' check (status in ('current', 'superseded', 'candidate')),
  supersedes_id int references hypotheses(id) on delete set null,
  revision_note text,
  session_id int references sessions(id) on delete set null,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists contradictions (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  description text not null,
  refs jsonb not null default '[]',
  status text not null default 'open' check (status in ('open', 'resolved')),
  session_id int references sessions(id) on delete set null,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists procedures (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  title text not null,
  description text not null,
  session_id int references sessions(id) on delete set null,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists self_model (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  kind text not null check (kind in ('capability', 'limitation', 'interest', 'assumption', 'change')),
  text text not null,
  origin text not null check (origin in ('system', 'reflection')),
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists claims (
  id serial primary key,
  review_status text not null default 'proposed' check (review_status in ('proposed', 'accepted', 'rejected', 'deferred')),
  reviewed_at timestamptz,
  kind text not null check (kind in ('observation', 'claim', 'conclusion')),
  statement text not null,
  origin text not null check (origin in ('user', 'agent')),
  source text,
  message_id int references messages(id) on delete set null,
  session_id int references sessions(id) on delete set null,
  reflection_id int references reflections(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists evaluation_runs (
  id serial primary key,
  suite text not null,
  version int not null,
  metrics jsonb not null,
  details jsonb not null,
  baseline_run_id int references evaluation_runs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists events (
  id serial primary key,
  type text not null,
  actor text not null default 'system' check (actor in ('system', 'agent', 'researcher')),
  summary text not null,
  ref text,
  session_id int references sessions(id) on delete set null,
  reflection_id int references reflections(id) on delete set null,
  data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_session_idx on messages (session_id, id);
create index if not exists reflections_session_idx on reflections (session_id, id);
create index if not exists events_created_idx on events (id desc);
create index if not exists hypotheses_lineage_idx on hypotheses (lineage_id, version);

-- v2: which signed-in researcher acted (null for system and agent events).
alter table events add column if not exists researcher text;

-- v3: work that runs after the request that asked for it (ADR 0005).
create table if not exists jobs (
  id serial primary key,
  kind text not null check (kind in ('reflection', 'consolidation')),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'timed_out')),
  session_id int references sessions(id) on delete cascade,
  message_id int references messages(id) on delete cascade,
  researcher text,
  attempt int not null default 1,
  retry_of int references jobs(id) on delete set null,
  error text,
  result jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  deadline_at timestamptz,
  finished_at timestamptz
);
create index if not exists jobs_session_idx on jobs (session_id, id desc);
create index if not exists jobs_active_idx on jobs (status) where status in ('queued', 'running');
-- v4: when each record entered and left accepted memory (ADR 0006).
-- A trigger sets both, so every path that changes review_status or replaces a
-- hypothesis version records it in the same statement, inside its transaction.
alter table concepts add column if not exists accepted_at timestamptz;
alter table concepts add column if not exists superseded_at timestamptz;
alter table relations add column if not exists accepted_at timestamptz;
alter table relations add column if not exists superseded_at timestamptz;
alter table hypotheses add column if not exists accepted_at timestamptz;
alter table hypotheses add column if not exists superseded_at timestamptz;
alter table claims add column if not exists accepted_at timestamptz;
alter table claims add column if not exists superseded_at timestamptz;

create or replace function aid_belief_dates() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    -- Only acceptance dates a record; a proposal never arrives with dates.
    if new.review_status = 'accepted' then
      new.accepted_at := coalesce(new.accepted_at, now());
    else
      new.accepted_at := null;
      new.superseded_at := null;
    end if;
  elsif new.review_status = 'accepted' and old.review_status <> 'accepted' then
    -- (Re)entering memory starts a new period of being held.
    if new.accepted_at is not distinct from old.accepted_at then
      new.accepted_at := now();
    end if;
    new.superseded_at := null;
  elsif old.review_status = 'accepted' and new.review_status <> 'accepted' then
    -- Rejected after acceptance: held until now.
    if new.superseded_at is not distinct from old.superseded_at then
      new.superseded_at := now();
    end if;
  end if;
  return new;
end $$;

create or replace function aid_hypothesis_superseded() returns trigger language plpgsql as $$
begin
  if new.status = 'superseded' and old.status <> 'superseded'
     and new.superseded_at is not distinct from old.superseded_at then
    new.superseded_at := now();
  end if;
  return new;
end $$;

drop trigger if exists concepts_belief_dates on concepts;
create trigger concepts_belief_dates before insert or update on concepts
  for each row execute function aid_belief_dates();
drop trigger if exists relations_belief_dates on relations;
create trigger relations_belief_dates before insert or update on relations
  for each row execute function aid_belief_dates();
drop trigger if exists hypotheses_belief_dates on hypotheses;
create trigger hypotheses_belief_dates before insert or update on hypotheses
  for each row execute function aid_belief_dates();
drop trigger if exists hypotheses_superseded on hypotheses;
create trigger hypotheses_superseded before update on hypotheses
  for each row execute function aid_hypothesis_superseded();
drop trigger if exists claims_belief_dates on claims;
create trigger claims_belief_dates before insert or update on claims
  for each row execute function aid_belief_dates();

-- Backfill records accepted before v4. reviewed_at is when the decision was
-- made; records accepted on creation (seeds, artifacts) fall back to created_at.
update concepts set accepted_at = coalesce(reviewed_at, created_at)
  where review_status = 'accepted' and accepted_at is null;
update relations set accepted_at = coalesce(reviewed_at, created_at)
  where review_status = 'accepted' and accepted_at is null;
update hypotheses set accepted_at = coalesce(reviewed_at, created_at)
  where review_status = 'accepted' and accepted_at is null;
update claims set accepted_at = coalesce(reviewed_at, created_at)
  where review_status = 'accepted' and accepted_at is null;
-- A superseded version stopped being held when its successor was accepted.
update hypotheses h set superseded_at = n.accepted_at
  from hypotheses n
  where n.supersedes_id = h.id and n.review_status = 'accepted'
    and h.status = 'superseded' and h.superseded_at is null;
create index if not exists hypotheses_held_idx on hypotheses (accepted_at, superseded_at);
`;
