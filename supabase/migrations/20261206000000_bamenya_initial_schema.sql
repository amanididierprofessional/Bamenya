-- Bamenya initial schema. Safe for the shared Astala Supabase project; all objects are Bamenya-prefixed.
-- Room state must be changed through trusted server-side operations, never unrestricted client UPDATEs.

create extension if not exists pgcrypto;
create schema if not exists bamenya_private;
revoke all on schema bamenya_private from public, anon, authenticated;

create table if not exists public.bamenya_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  created_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  current_turn_user_id uuid references auth.users(id) on delete set null,
  question_index integer not null default 0 check (question_index >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bamenya_players (
  room_id uuid not null references public.bamenya_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  seat smallint not null check (seat in (1,2)),
  hearts smallint not null default 3 check (hearts between 0 and 3),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat)
);

create table if not exists public.bamenya_questions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.bamenya_rooms(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 240),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  correct_option smallint not null check (correct_option between 0 and 3),
  sort_order integer not null check (sort_order >= 0),
  created_at timestamptz not null default now(),
  unique (room_id, sort_order)
);

create table if not exists public.bamenya_answers (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.bamenya_rooms(id) on delete cascade,
  question_id uuid not null references public.bamenya_questions(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  selected_option smallint not null check (selected_option between 0 and 3),
  is_correct boolean not null,
  answered_at timestamptz not null default now(),
  unique (question_id, player_id)
);

create table if not exists public.bamenya_music (
  room_id uuid primary key references public.bamenya_rooms(id) on delete cascade,
  youtube_video_id text,
  title text,
  artist text,
  thumbnail_url text,
  is_playing boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (youtube_video_id is null or youtube_video_id ~ '^[A-Za-z0-9_-]{11}$')
);

create index if not exists bamenya_players_user_idx on public.bamenya_players(user_id);
create index if not exists bamenya_questions_room_order_idx on public.bamenya_questions(room_id, sort_order);
create index if not exists bamenya_answers_room_idx on public.bamenya_answers(room_id, answered_at);

-- Membership helper avoids recursive RLS policies on bamenya_players.
create or replace function bamenya_bamenya_private.is_bamenya_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bamenya_players p
    where p.room_id = p_room_id and p.user_id = (select auth.uid())
  );
$$;
revoke all on function bamenya_bamenya_private.is_bamenya_member(uuid) from public, anon;
grant usage on schema bamenya_private to authenticated;
grant execute on function bamenya_private.is_bamenya_member(uuid) to authenticated;

alter table public.bamenya_rooms enable row level security;
alter table public.bamenya_players enable row level security;
alter table public.bamenya_questions enable row level security;
alter table public.bamenya_answers enable row level security;
alter table public.bamenya_music enable row level security;

grant select, insert on public.bamenya_rooms to authenticated;
grant select on public.bamenya_players to authenticated;
grant select, insert on public.bamenya_questions to authenticated;
grant select on public.bamenya_answers to authenticated;
grant select on public.bamenya_music to authenticated;

-- Keep the answer key hidden from browser clients.
revoke select on public.bamenya_questions from authenticated;
grant select (id, room_id, created_by, prompt, options, sort_order, created_at)
on public.bamenya_questions to authenticated;

create policy "room creator can create a room"
on public.bamenya_rooms for insert to authenticated
with check (created_by = (select auth.uid()));

create policy "room participants can view their rooms"
on public.bamenya_rooms for select to authenticated
using (created_by = (select auth.uid()) or bamenya_private.is_bamenya_member(id));

create policy "room participants can view room members"
on public.bamenya_players for select to authenticated
using (bamenya_private.is_bamenya_member(room_id));

create policy "room participants can view questions"
on public.bamenya_questions for select to authenticated
using (bamenya_private.is_bamenya_member(room_id));

create policy "room creator can add questions"
on public.bamenya_questions for insert to authenticated
with check (
  created_by = (select auth.uid()) and exists (
    select 1 from public.bamenya_rooms r
    where r.id = room_id and r.created_by = (select auth.uid())
  )
);

create policy "players can view room answers"
on public.bamenya_answers for select to authenticated
using (bamenya_private.is_bamenya_member(room_id));

create policy "players can view room music"
on public.bamenya_music for select to authenticated
using (bamenya_private.is_bamenya_member(room_id));

-- Realtime changefeeds for participant-visible room state.
do $$ begin
  alter publication supabase_realtime add table public.bamenya_rooms;
exception when duplicate_object then null; when undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.bamenya_players;
exception when duplicate_object then null; when undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.bamenya_music;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- NOTE: Room-join and answer-submission RPCs are intentionally not included yet.
-- They must validate room codes, seats, turn order and correct answers server-side.
