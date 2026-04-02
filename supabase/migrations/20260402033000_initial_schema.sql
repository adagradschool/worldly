create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  timezone text default 'America/New_York',
  default_provider_connection_id uuid,
  settings_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.provider_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider_type text not null,
  auth_method text not null,
  status text not null default 'active',
  external_account_label text,
  secret_ref text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  status text not null default 'active',
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  archived_at timestamptz,
  unique (user_id, slug)
);

create table if not exists public.artifacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  artifact_type text not null,
  slug text not null,
  title text,
  status text not null default 'active',
  current_version_id uuid,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (user_id, slug)
);

create table if not exists public.artifact_versions (
  id uuid primary key default gen_random_uuid(),
  artifact_id uuid not null references public.artifacts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content_format text not null default 'markdown',
  content_text text not null,
  content_json jsonb,
  source_commit_id uuid,
  created_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.artifacts
  drop constraint if exists artifacts_current_version_id_fkey;

alter table public.artifacts
  add constraint artifacts_current_version_id_fkey
  foreign key (current_version_id) references public.artifact_versions(id) on delete set null;

create table if not exists public.input_captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  raw_text text not null,
  normalized_text text,
  surface text not null default 'web',
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.ritual_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ritual_type text not null,
  route text,
  surface text not null default 'web',
  user_intent text,
  status text not null default 'running',
  started_at timestamptz not null default timezone('utc'::text, now()),
  completed_at timestamptz,
  provider_connection_id uuid references public.provider_connections(id) on delete set null,
  input_capture_id uuid references public.input_captures(id) on delete set null,
  summary_text text
);

create table if not exists public.staged_change_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ritual_run_id uuid not null references public.ritual_runs(id) on delete cascade,
  status text not null default 'open',
  summary_text text,
  review_mode_default text not null default 'summary',
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.staged_artifact_changes (
  id uuid primary key default gen_random_uuid(),
  change_set_id uuid not null references public.staged_change_sets(id) on delete cascade,
  artifact_id uuid not null references public.artifacts(id) on delete cascade,
  change_type text not null,
  before_version_id uuid references public.artifact_versions(id) on delete set null,
  after_content_text text,
  after_content_json jsonb,
  diff_text text,
  summary_text text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.commits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_commit_id uuid references public.commits(id) on delete set null,
  ritual_run_id uuid references public.ritual_runs(id) on delete set null,
  change_set_id uuid references public.staged_change_sets(id) on delete set null,
  commit_type text not null,
  summary_text text,
  user_intent text,
  surface text not null default 'web',
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.commit_artifacts (
  id uuid primary key default gen_random_uuid(),
  commit_id uuid not null references public.commits(id) on delete cascade,
  artifact_id uuid not null references public.artifacts(id) on delete cascade,
  artifact_version_id uuid references public.artifact_versions(id) on delete set null,
  change_type text not null
);

create table if not exists public.lenspacks (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references public.profiles(id) on delete cascade,
  visibility text not null default 'private',
  slug text not null,
  name text not null,
  source_label text,
  description text,
  version text not null default '1',
  content_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create unique index if not exists lenspacks_owner_slug_idx
  on public.lenspacks (owner_user_id, slug);

create table if not exists public.ritual_lenspacks (
  id uuid primary key default gen_random_uuid(),
  ritual_run_id uuid not null references public.ritual_runs(id) on delete cascade,
  lenspack_id uuid not null references public.lenspacks(id) on delete cascade,
  applied_reason text
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update
    set email = excluded.email,
        updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists set_provider_connections_updated_at on public.provider_connections;
create trigger set_provider_connections_updated_at before update on public.provider_connections
for each row execute procedure public.set_updated_at();

drop trigger if exists set_projects_updated_at on public.projects;
create trigger set_projects_updated_at before update on public.projects
for each row execute procedure public.set_updated_at();

drop trigger if exists set_artifacts_updated_at on public.artifacts;
create trigger set_artifacts_updated_at before update on public.artifacts
for each row execute procedure public.set_updated_at();

drop trigger if exists set_staged_change_sets_updated_at on public.staged_change_sets;
create trigger set_staged_change_sets_updated_at before update on public.staged_change_sets
for each row execute procedure public.set_updated_at();

drop trigger if exists set_lenspacks_updated_at on public.lenspacks;
create trigger set_lenspacks_updated_at before update on public.lenspacks
for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.provider_connections enable row level security;
alter table public.projects enable row level security;
alter table public.artifacts enable row level security;
alter table public.artifact_versions enable row level security;
alter table public.input_captures enable row level security;
alter table public.ritual_runs enable row level security;
alter table public.staged_change_sets enable row level security;
alter table public.staged_artifact_changes enable row level security;
alter table public.commits enable row level security;
alter table public.commit_artifacts enable row level security;
alter table public.lenspacks enable row level security;
alter table public.ritual_lenspacks enable row level security;

create policy "users can read own profile" on public.profiles
for select using (auth.uid() = id);

create policy "users can update own profile" on public.profiles
for update using (auth.uid() = id);

create policy "user-owned rows are accessible" on public.provider_connections
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned projects are accessible" on public.projects
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned artifacts are accessible" on public.artifacts
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned artifact versions are accessible" on public.artifact_versions
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned input captures are accessible" on public.input_captures
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned ritual runs are accessible" on public.ritual_runs
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "user-owned staged change sets are accessible" on public.staged_change_sets
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "staged artifact changes follow artifact ownership" on public.staged_artifact_changes
for all using (
  exists (
    select 1 from public.artifacts a
    where a.id = staged_artifact_changes.artifact_id and a.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.artifacts a
    where a.id = staged_artifact_changes.artifact_id and a.user_id = auth.uid()
  )
);

create policy "user-owned commits are accessible" on public.commits
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "commit artifacts follow commit ownership" on public.commit_artifacts
for all using (
  exists (
    select 1 from public.commits c
    where c.id = commit_artifacts.commit_id and c.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.commits c
    where c.id = commit_artifacts.commit_id and c.user_id = auth.uid()
  )
);

create policy "private or owned lenspacks are readable" on public.lenspacks
for select using (
  visibility = 'public' or owner_user_id = auth.uid()
);

create policy "owned lenspacks are writable" on public.lenspacks
for all using (owner_user_id = auth.uid()) with check (owner_user_id = auth.uid());

create policy "ritual lenspacks follow ritual ownership" on public.ritual_lenspacks
for all using (
  exists (
    select 1 from public.ritual_runs r
    where r.id = ritual_lenspacks.ritual_run_id and r.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.ritual_runs r
    where r.id = ritual_lenspacks.ritual_run_id and r.user_id = auth.uid()
  )
);
