-- Run in Supabase → SQL Editor → New query → Run

create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  list_id    uuid references public.lists(id) on delete set null,
  title      text not null default 'Untitled Note',
  content    text,
  color      text not null default 'yellow',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_user_id_idx on public.notes(user_id);
alter table public.notes enable row level security;

drop policy if exists "select own notes" on public.notes;
drop policy if exists "insert own notes" on public.notes;
drop policy if exists "update own notes" on public.notes;
drop policy if exists "delete own notes" on public.notes;

create policy "select own notes" on public.notes for select using (auth.uid() = user_id);
create policy "insert own notes" on public.notes for insert with check (auth.uid() = user_id);
create policy "update own notes" on public.notes for update using (auth.uid() = user_id);
create policy "delete own notes" on public.notes for delete using (auth.uid() = user_id);

create or replace function public.notes_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.notes_set_updated_at();

alter publication supabase_realtime add table public.notes;
