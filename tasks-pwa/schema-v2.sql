-- Run this in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run multiple times (uses IF NOT EXISTS / OR REPLACE).

-- Lists table
create table if not exists public.lists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  emoji      text not null default '📋',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists lists_user_id_idx on public.lists(user_id);
alter table public.lists enable row level security;
drop policy if exists "select own lists" on public.lists;
drop policy if exists "insert own lists" on public.lists;
drop policy if exists "update own lists" on public.lists;
drop policy if exists "delete own lists" on public.lists;
create policy "select own lists" on public.lists for select using (auth.uid() = user_id);
create policy "insert own lists" on public.lists for insert with check (auth.uid() = user_id);
create policy "update own lists" on public.lists for update using (auth.uid() = user_id);
create policy "delete own lists" on public.lists for delete using (auth.uid() = user_id);

-- Add new columns to tasks (safe if already exist via try/catch approach)
do $$ begin
  begin alter table public.tasks add column list_id uuid references public.lists(id) on delete set null; exception when duplicate_column then null; end;
  begin alter table public.tasks add column status text not null default 'todo'; exception when duplicate_column then null; end;
  begin alter table public.tasks add column description text; exception when duplicate_column then null; end;
  begin alter table public.tasks add column sort_order integer not null default 0; exception when duplicate_column then null; end;
end $$;

-- Subtasks table
create table if not exists public.subtasks (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  completed  boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists subtasks_task_id_idx on public.subtasks(task_id);
alter table public.subtasks enable row level security;
drop policy if exists "select own subtasks" on public.subtasks;
drop policy if exists "insert own subtasks" on public.subtasks;
drop policy if exists "update own subtasks" on public.subtasks;
drop policy if exists "delete own subtasks" on public.subtasks;
create policy "select own subtasks" on public.subtasks for select using (auth.uid() = user_id);
create policy "insert own subtasks" on public.subtasks for insert with check (auth.uid() = user_id);
create policy "update own subtasks" on public.subtasks for update using (auth.uid() = user_id);
create policy "delete own subtasks" on public.subtasks for delete using (auth.uid() = user_id);

-- Realtime for new tables
alter publication supabase_realtime add table public.lists;
alter publication supabase_realtime add table public.subtasks;
