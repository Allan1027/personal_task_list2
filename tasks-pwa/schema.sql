-- Run this once in Supabase Dashboard → SQL Editor → New query → Run.

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null,
  due         date,
  priority    text not null default 'medium' check (priority in ('low','medium','high')),
  completed   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists tasks_user_id_idx on public.tasks(user_id);

-- Row-level security: each user only sees and edits their own rows.
alter table public.tasks enable row level security;

drop policy if exists "select own tasks" on public.tasks;
drop policy if exists "insert own tasks" on public.tasks;
drop policy if exists "update own tasks" on public.tasks;
drop policy if exists "delete own tasks" on public.tasks;

create policy "select own tasks" on public.tasks
  for select using (auth.uid() = user_id);
create policy "insert own tasks" on public.tasks
  for insert with check (auth.uid() = user_id);
create policy "update own tasks" on public.tasks
  for update using (auth.uid() = user_id);
create policy "delete own tasks" on public.tasks
  for delete using (auth.uid() = user_id);

-- Realtime: lets phone see laptop edits (and vice-versa) instantly.
alter publication supabase_realtime add table public.tasks;

-- Auto-bump updated_at on edits.
create or replace function public.tasks_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.tasks_set_updated_at();
