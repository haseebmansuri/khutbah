-- Phase 2: the central database.
-- Rules: original text columns are never modified (normalised copies sit beside them);
-- every masjid row names its data source and licence; listeners stay anonymous.

create extension if not exists vector;

-- Where data comes from, and under which licence (Phase 3 adds Qur'an, hadith and the rest).
create table data_sources (
  id text primary key,
  name text not null,
  url text,
  licence text not null,
  licence_url text,
  status text not null check (status in ('ok', 'under_review', 'non_commercial', 'removed')),
  note text,
  updated_at timestamptz not null default now()
);

-- Accounts are for mosque committees, reviewers and super-admins. Listeners never need one.
create table users (
  id uuid primary key default gen_random_uuid(),
  email text,
  phone text,
  name text not null default '',
  role text not null default 'member' check (role in ('member', 'reviewer', 'super_admin')),
  created_at timestamptz not null default now(),
  last_sign_in timestamptz,
  check (email is not null or phone is not null)
);
create unique index users_email on users (lower(email)) where email is not null;
create unique index users_phone on users (phone) where phone is not null;

-- The directory. 'osm' rows are the OpenStreetMap layer (ODbL); 'masjid' rows were added by a
-- masjid and are listed only after a super-admin approves them.
create table masjids (
  id text primary key,
  source_id text not null references data_sources (id),
  status text not null default 'listed' check (status in ('listed', 'pending', 'rejected')),
  name text not null,
  local_name text,
  name_ur text,
  name_gu text,
  city text not null,
  address text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  denomination text,
  wheelchair text,
  website text,
  osm_url text,
  submitted_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index masjids_city on masjids (city) where status = 'listed';

-- Who may manage a masjid (its committee). A claim is 'pending' until a super-admin approves it.
create table masjid_members (
  masjid_id text not null references masjids (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected')),
  created_at timestamptz not null default now(),
  primary key (masjid_id, user_id)
);
create index masjid_members_user on masjid_members (user_id);

-- What a masjid publishes about itself: Jumu'ah and jama'at times, imam, languages, facilities.
create table masjid_profiles (
  masjid_id text primary key references masjids (id) on delete cascade,
  profile jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references users (id) on delete set null
);

-- One-time sign-in codes (stored hashed) and signed-in sessions (token stored hashed).
create table sign_in_codes (
  id int generated always as identity primary key,
  identifier text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index sign_in_codes_identifier on sign_in_codes (identifier, created_at desc);

create table auth_sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen timestamptz not null default now()
);
create index auth_sessions_user on auth_sessions (user_id);

-- Mosque broadcasts and what was said in them.
create table live_sessions (
  code text primary key,
  masjid_id text references masjids (id) on delete set null,
  mosque text not null,
  title text not null,
  imam text,
  languages jsonb not null,
  console_key_hash text not null,
  started_by uuid references users (id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index live_sessions_masjid on live_sessions (masjid_id, started_at desc);
create index live_sessions_open on live_sessions (started_at) where ended_at is null;

create table transcript_segments (
  session_code text not null references live_sessions (code) on delete cascade,
  seq int not null,
  cid text,                 -- the console's id for the sentence: a resent sentence is stored once
  at_seconds real not null,
  ar text not null,         -- as recognised: never modified
  ar_norm text not null,    -- harakat removed, letter variants unified: for search only
  tr jsonb not null default '{}',
  pieces jsonb,
  verses jsonb,
  recited boolean not null default false,
  search tsvector generated always as (
    to_tsvector('arabic', ar_norm)
    || to_tsvector('english', coalesce(tr ->> 'en', ''))
    || jsonb_to_tsvector('simple', tr, '["string"]')
  ) stored,
  primary key (session_code, seq)
);
create index transcript_search on transcript_segments using gin (search);

-- Translation memory (each sentence translated by the model once) and khutbah notes.
create table translation_memory (
  src text not null,
  lang text not null,
  text text not null,
  source text not null,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  primary key (src, lang)
);

create table notes (
  key text primary key,
  lang text not null,
  notes jsonb not null,
  created_at timestamptz not null default now()
);

-- The review queue and its record: who asked, who decided, when, and why.
create table verifications (
  id int generated always as identity primary key,
  kind text not null check (kind in ('masjid_claim', 'masjid_submission')),
  entity_id text not null,
  requested_by uuid references users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  detail jsonb not null default '{}',
  reviewer_id uuid references users (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index verifications_queue on verifications (status, created_at);

-- Who changed what (mosque data, memberships, broadcasts). No listener data.
create table audit_log (
  id int generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references users (id) on delete set null,
  actor text not null,
  action text not null,
  entity text,
  detail jsonb
);
create index audit_log_at on audit_log (at desc);

insert into data_sources (id, name, url, licence, licence_url, status, note) values
  ('osm', 'OpenStreetMap contributors', 'https://www.openstreetmap.org', 'ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', 'ok', 'Masjid names and locations; kept as a separate layer'),
  ('masjid', 'Submitted by the masjid', null, 'Masjid''s own information', null, 'ok', 'Listed after a super-admin approves it');
