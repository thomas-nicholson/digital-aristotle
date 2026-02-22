-- Postgres schema draft for hosted production persistence.

create table if not exists users (
  id uuid primary key,
  email text not null unique,
  display_name text not null,
  role text not null check (role in ('student', 'guardian', 'teacher', 'admin')),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists learner_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  age_band text not null check (age_band in ('u13', '13-17', '18+')),
  guardian_email text,
  consent_version text not null,
  consent_granted_at timestamptz not null
);

create table if not exists mastery_states (
  user_id uuid not null references users(id) on delete cascade,
  skill_id text not null,
  score double precision not null,
  attempts integer not null,
  streak integer not null,
  updated_at timestamptz not null,
  primary key (user_id, skill_id)
);

create table if not exists review_schedules (
  user_id uuid not null references users(id) on delete cascade,
  skill_id text not null,
  ease_factor double precision not null,
  interval_days integer not null,
  repetitions integer not null,
  due_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, skill_id)
);

create table if not exists attempts (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  question_id text not null,
  skill_id text not null,
  correct boolean not null,
  submitted_answer text not null,
  confidence integer not null,
  response_time_ms integer not null,
  created_at timestamptz not null default now()
);

create table if not exists streak_checkins (
  user_id uuid not null references users(id) on delete cascade,
  checkin_date date not null,
  primary key (user_id, checkin_date)
);

create table if not exists subscriptions (
  user_id uuid primary key references users(id) on delete cascade,
  plan text not null check (plan in ('free', 'pro')),
  status text not null check (status in ('active', 'cancelled')),
  updated_at timestamptz not null
);

create table if not exists audit_events (
  id uuid primary key,
  actor_user_id uuid not null references users(id),
  action text not null,
  metadata jsonb not null,
  created_at timestamptz not null default now()
);
