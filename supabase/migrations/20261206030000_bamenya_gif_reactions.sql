-- Live, room-scoped GIF reactions for Bamenya.
create table if not exists public.bamenya_reactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.bamenya_rooms(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  gif_url text not null check (gif_url ~ '^https://'),
  preview_url text not null check (preview_url ~ '^https://'),
  description text not null default '' check (char_length(description) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists bamenya_reactions_room_created_idx
  on public.bamenya_reactions(room_id, created_at desc);
alter table public.bamenya_reactions enable row level security;
grant select, insert on public.bamenya_reactions to authenticated;
drop policy if exists "room members can view GIF reactions" on public.bamenya_reactions;
create policy "room members can view GIF reactions"
  on public.bamenya_reactions for select to authenticated
  using (bamenya_private.is_bamenya_member(room_id));
drop policy if exists "players can send their own GIF reactions" on public.bamenya_reactions;
create policy "players can send their own GIF reactions"
  on public.bamenya_reactions for insert to authenticated
  with check (
    player_id = (select auth.uid())
    and bamenya_private.is_bamenya_member(room_id)
  );
do $$ begin
  alter publication supabase_realtime add table public.bamenya_reactions;
exception when duplicate_object then null; when undefined_object then null;
end $$;
