-- Bamenya multiplayer room RPCs and guest-safe access.
-- Guests use Supabase anonymous Auth; no email registration is required to join.
alter table public.bamenya_rooms
  add column if not exists winner_user_id uuid references auth.users(id) on delete set null;

-- State changes are performed only by these SECURITY DEFINER functions.
revoke insert, update, delete on public.bamenya_rooms from authenticated;
revoke insert, update, delete on public.bamenya_players from authenticated;
revoke insert, update, delete on public.bamenya_questions from authenticated;
revoke insert, update, delete on public.bamenya_answers from authenticated;
revoke insert, update, delete on public.bamenya_music from authenticated;

create or replace function public.bamenya_create_room(
  p_display_name text,
  p_questions jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.bamenya_rooms%rowtype;
  v_code text;
  v_question jsonb;
  v_order integer := 0;
begin
  if v_user is null then raise exception 'Sign in before creating a room.'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'A registered account is required to create a room.';
  end if;
  if char_length(trim(coalesce(p_display_name,''))) not between 1 and 40 then
    raise exception 'Your display name must be between 1 and 40 characters.';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) < 1 or jsonb_array_length(p_questions) > 20 then
    raise exception 'Add between 1 and 20 questions before creating the room.';
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from public.bamenya_rooms r where r.code = v_code);
  end loop;

  insert into public.bamenya_rooms(code, created_by, status, current_turn_user_id)
  values(v_code, v_user, 'waiting', v_user)
  returning * into v_room;

  insert into public.bamenya_players(room_id,user_id,display_name,seat)
  values(v_room.id,v_user,trim(p_display_name),1);

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    if char_length(trim(coalesce(v_question->>'prompt',''))) not between 1 and 240
       or jsonb_typeof(v_question->'options') <> 'array'
       or jsonb_array_length(v_question->'options') not between 2 and 4
       or coalesce((v_question->>'correct_option')::integer,-1) < 0
       or coalesce((v_question->>'correct_option')::integer,-1) >= jsonb_array_length(v_question->'options') then
      raise exception 'One of your questions has invalid text, choices or correct answer.';
    end if;
    insert into public.bamenya_questions(room_id,created_by,prompt,options,correct_option,sort_order)
    values(v_room.id,v_user,trim(v_question->>'prompt'),v_question->'options',(v_question->>'correct_option')::smallint,v_order);
    v_order := v_order + 1;
  end loop;

  return jsonb_build_object('room_id',v_room.id,'code',v_code,'status',v_room.status);
end;
$$;

create or replace function public.bamenya_join_room(
  p_code text,
  p_display_name text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.bamenya_rooms%rowtype;
  v_existing public.bamenya_players%rowtype;
begin
  if v_user is null then raise exception 'Continue as a guest before joining.'; end if;
  if char_length(trim(coalesce(p_display_name,''))) not between 1 and 40 then
    raise exception 'Your display name must be between 1 and 40 characters.';
  end if;
  select * into v_room from public.bamenya_rooms r where r.code = upper(trim(p_code)) for update;
  if not found then raise exception 'We could not find that room. Check the code and try again.'; end if;

  select * into v_existing from public.bamenya_players p where p.room_id=v_room.id and p.user_id=v_user;
  if found then
    return jsonb_build_object('room_id',v_room.id,'code',v_room.code,'seat',v_existing.seat,'status',v_room.status);
  end if;
  if v_room.status <> 'waiting' then raise exception 'This room has already started or is closed.'; end if;
  if exists(select 1 from public.bamenya_players p where p.room_id=v_room.id and p.seat=2) then
    raise exception 'This room already has two players.';
  end if;
  if v_room.created_by = v_user then raise exception 'Open the room as its creator instead.'; end if;

  insert into public.bamenya_players(room_id,user_id,display_name,seat)
  values(v_room.id,v_user,trim(p_display_name),2);
  return jsonb_build_object('room_id',v_room.id,'code',v_room.code,'seat',2,'status',v_room.status);
end;
$$;

create or replace function public.bamenya_start_game(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.bamenya_rooms%rowtype;
  v_player_count integer;
  v_question_count integer;
begin
  select * into v_room from public.bamenya_rooms r where r.id=p_room_id for update;
  if not found or v_room.created_by <> auth.uid() then raise exception 'Only the room creator can start this game.'; end if;
  if v_room.status <> 'waiting' then raise exception 'This game has already started.'; end if;
  select count(*) into v_player_count from public.bamenya_players p where p.room_id=p_room_id;
  select count(*) into v_question_count from public.bamenya_questions q where q.room_id=p_room_id;
  if v_player_count <> 2 then raise exception 'Waiting for your friend to join.'; end if;
  if v_question_count < 1 then raise exception 'Add at least one question first.'; end if;
  update public.bamenya_rooms set status='playing',question_index=0,current_turn_user_id=created_by,updated_at=now() where id=p_room_id;
  return jsonb_build_object('status','playing','current_turn_user_id',v_room.created_by);
end;
$$;

create or replace function public.bamenya_submit_answer(
  p_room_id uuid,
  p_question_id uuid,
  p_selected_option smallint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.bamenya_rooms%rowtype;
  v_question public.bamenya_questions%rowtype;
  v_other uuid;
  v_hearts smallint;
  v_correct boolean;
  v_total integer;
  v_winner uuid;
  v_finished boolean := false;
begin
  select * into v_room from public.bamenya_rooms r where r.id=p_room_id for update;
  if not found or v_room.status <> 'playing' then raise exception 'This game is not currently accepting answers.'; end if;
  if v_room.current_turn_user_id <> auth.uid() then raise exception 'It is not your turn yet.'; end if;
  select * into v_question from public.bamenya_questions q
    where q.id=p_question_id and q.room_id=p_room_id and q.sort_order=v_room.question_index;
  if not found then raise exception 'That question is no longer active.'; end if;
  if p_selected_option < 0 or p_selected_option >= jsonb_array_length(v_question.options) then
    raise exception 'Choose one of the available answers.';
  end if;
  v_correct := p_selected_option = v_question.correct_option;
  insert into public.bamenya_answers(room_id,question_id,player_id,selected_option,is_correct)
  values(p_room_id,p_question_id,auth.uid(),p_selected_option,v_correct);
  update public.bamenya_players set hearts=greatest(0,hearts - case when v_correct then 0 else 1 end)
    where room_id=p_room_id and user_id=auth.uid() returning hearts into v_hearts;
  select user_id into v_other from public.bamenya_players where room_id=p_room_id and user_id<>auth.uid() limit 1;
  select count(*) into v_total from public.bamenya_questions where room_id=p_room_id;

  if v_hearts=0 or v_room.question_index+1>=v_total then
    v_finished := true;
    if v_hearts=0 then
      v_winner := v_other;
    else
      select p.user_id into v_winner from public.bamenya_players p
      where p.room_id=p_room_id order by p.hearts desc,p.seat asc limit 1;
    end if;
    update public.bamenya_rooms set status='finished',winner_user_id=v_winner,updated_at=now() where id=p_room_id;
  else
    update public.bamenya_rooms set question_index=question_index+1,current_turn_user_id=v_other,updated_at=now() where id=p_room_id;
  end if;
  return jsonb_build_object('is_correct',v_correct,'hearts',v_hearts,'finished',v_finished,'winner_user_id',v_winner);
end;
$$;

create or replace function public.bamenya_set_music(
  p_room_id uuid,
  p_video_id text,
  p_title text,
  p_artist text,
  p_thumbnail_url text,
  p_is_playing boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists(select 1 from public.bamenya_players p where p.room_id=p_room_id and p.user_id=auth.uid()) then
    raise exception 'Only players in this room can control its music.';
  end if;
  if p_video_id is not null and p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Invalid YouTube video.'; end if;
  insert into public.bamenya_music(room_id,youtube_video_id,title,artist,thumbnail_url,is_playing,updated_by,updated_at)
  values(p_room_id,p_video_id,p_title,p_artist,p_thumbnail_url,coalesce(p_is_playing,false),auth.uid(),now())
  on conflict(room_id) do update set youtube_video_id=excluded.youtube_video_id,title=excluded.title,
    artist=excluded.artist,thumbnail_url=excluded.thumbnail_url,is_playing=excluded.is_playing,
    updated_by=excluded.updated_by,updated_at=now();
end;
$$;

create or replace function public.bamenya_toggle_music(p_room_id uuid,p_is_playing boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists(select 1 from public.bamenya_players p where p.room_id=p_room_id and p.user_id=auth.uid()) then
    raise exception 'Only players in this room can control its music.';
  end if;
  update public.bamenya_music set is_playing=p_is_playing,updated_by=auth.uid(),updated_at=now() where room_id=p_room_id;
end;
$$;

revoke all on function public.bamenya_create_room(text,jsonb) from public,anon;
revoke all on function public.bamenya_join_room(text,text) from public,anon;
revoke all on function public.bamenya_start_game(uuid) from public,anon;
revoke all on function public.bamenya_submit_answer(uuid,uuid,smallint) from public,anon;
revoke all on function public.bamenya_set_music(uuid,text,text,text,text,boolean) from public,anon;
revoke all on function public.bamenya_toggle_music(uuid,boolean) from public,anon;
grant execute on function public.bamenya_create_room(text,jsonb) to authenticated;
grant execute on function public.bamenya_join_room(text,text) to authenticated;
grant execute on function public.bamenya_start_game(uuid) to authenticated;
grant execute on function public.bamenya_submit_answer(uuid,uuid,smallint) to authenticated;
grant execute on function public.bamenya_set_music(uuid,text,text,text,text,boolean) to authenticated;
grant execute on function public.bamenya_toggle_music(uuid,boolean) to authenticated;

do $$ begin alter publication supabase_realtime add table public.bamenya_questions;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.bamenya_answers;
exception when duplicate_object then null; when undefined_object then null; end $$;
