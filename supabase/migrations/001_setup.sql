-- Safe to run again. Nothing is dropped except this app's own policies.
create table if not exists rooms(id uuid primary key default gen_random_uuid(), token text unique not null check (length(token)>=32), host uuid not null, mode text not null check (mode in ('1v1','2v2')), timer int not null check (timer in (15,30,60)), state jsonb, version int not null default 0, updated_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours');
create table if not exists room_players(room_id uuid references rooms on delete cascade, user_id uuid not null, seat int not null check (seat between 0 and 3), nickname text not null check (length(nickname) between 1 and 14), avatar int not null default 0, primary key(room_id,user_id), unique(room_id,seat));
create table if not exists chat_messages(id bigint generated always as identity primary key, room_id uuid not null references rooms on delete cascade, user_id uuid not null, nickname text not null, body text not null check (length(body) between 1 and 120), created_at timestamptz not null default now());
alter table room_players add column if not exists ready boolean not null default false;
alter table rooms add column if not exists banned uuid[] not null default '{}';
create index if not exists chat_room on chat_messages(room_id,id);

create or replace function is_member(r uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from room_players where room_id=r and user_id=auth.uid()) $$;
create or replace function can_topic(t text) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from room_players where 'room:'||room_id=t and user_id=auth.uid()) $$;

alter table rooms enable row level security;
alter table room_players enable row level security;
alter table chat_messages enable row level security;
revoke insert,update,delete on rooms,room_players,chat_messages from anon,authenticated;
grant select on rooms,room_players,chat_messages to authenticated;
drop policy if exists m on rooms; create policy m on rooms for select to authenticated using (is_member(id));
drop policy if exists m on room_players; create policy m on room_players for select to authenticated using (is_member(room_id));
drop policy if exists m on chat_messages; create policy m on chat_messages for select to authenticated using (is_member(room_id));
drop policy if exists carrom_read on realtime.messages; create policy carrom_read on realtime.messages for select to authenticated using (public.can_topic(realtime.topic()));
drop policy if exists carrom_write on realtime.messages; create policy carrom_write on realtime.messages for insert to authenticated with check (public.can_topic(realtime.topic()));

create or replace function enter_room(p_token text,p_create boolean,p_mode text,p_timer int,p_name text,p_avatar int) returns uuid language plpgsql security definer set search_path=public as $$
declare r rooms; s int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from rooms where expires_at<now();
  if p_create then insert into rooms(token,host,mode,timer) values(p_token,auth.uid(),p_mode,p_timer) on conflict(token) do nothing; end if;
  select * into r from rooms where token=p_token for update;
  if not found then raise exception 'room_not_found'; end if;
  if is_member(r.id) then return r.id; end if;
  if auth.uid()=any(r.banned) then raise exception 'removed'; end if;
  if r.state is not null then raise exception 'match_started'; end if;
  select min(g) into s from generate_series(0, case r.mode when '2v2' then 3 else 1 end) g where g not in (select seat from room_players where room_id=r.id);
  if s is null then raise exception 'room_full'; end if;
  insert into room_players(room_id,user_id,seat,nickname,avatar) values(r.id,auth.uid(),s,left(trim(p_name),14),p_avatar);
  return r.id;
end $$;

create or replace function leave_room(p_room uuid) returns void language plpgsql security definer set search_path=public as $$
declare r rooms; n uuid;
begin
  select * into r from rooms where id=p_room for update;
  if not is_member(p_room) or r.state is not null then return; end if;  -- seats are kept during a match so players can rejoin
  delete from room_players where room_id=p_room and user_id=auth.uid();
  select user_id into n from room_players where room_id=p_room order by seat limit 1;
  if n is null then delete from rooms where id=p_room;
  elsif r.host=auth.uid() then update rooms set host=n where id=p_room; end if;
end $$;

create or replace function start_match(p_room uuid,p_state jsonb) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where id=p_room for update;
  if r.host is distinct from auth.uid() then raise exception 'host_only'; end if;
  if (select count(*) from room_players where room_id=p_room) <> (case r.mode when '2v2' then 4 else 2 end) then raise exception 'not_enough_players'; end if;
  if exists(select 1 from room_players where room_id=p_room and user_id<>r.host and not ready) then raise exception 'not_ready'; end if;
  if r.state is not null and r.state->>'winner' is null then raise exception 'match_running'; end if;
  update rooms set state=jsonb_set(p_state,'{v}',to_jsonb(r.version+1)), version=r.version+1, updated_at=now() where id=p_room;
end $$;

create or replace function save_state(p_room uuid,p_state jsonb,p_version int) returns void language plpgsql security definer set search_path=public as $$
declare r rooms; my_seat int;
begin
  select * into r from rooms where id=p_room for update;
  select seat into my_seat from room_players where room_id=p_room and user_id=auth.uid();
  if my_seat is null or r.state is null then raise exception 'not_allowed'; end if;
  if r.version<>p_version or r.state->>'winner' is not null then raise exception 'stale_state'; end if;
  if my_seat<>(r.state->>'turn')::int and not (r.host=auth.uid() and now()>r.updated_at+make_interval(secs=>r.timer)) then raise exception 'not_your_turn'; end if;
  if pg_column_size(p_state)>20000 then raise exception 'too_large'; end if;
  update rooms set state=jsonb_set(p_state,'{v}',to_jsonb(p_version+1)), version=p_version+1, updated_at=now(), expires_at=now()+interval '24 hours' where id=p_room;
end $$;

create or replace function send_chat(p_room uuid,p_body text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_member(p_room) then raise exception 'not_allowed'; end if;
  if exists(select 1 from chat_messages where room_id=p_room and user_id=auth.uid() and created_at>now()-interval '1 second') then raise exception 'too_fast'; end if;
  insert into chat_messages(room_id,user_id,nickname,body) select p_room,auth.uid(),nickname,left(trim(p_body),120) from room_players where room_id=p_room and user_id=auth.uid();
end $$;

create or replace function set_ready(p_room uuid,p_ready boolean) returns void language sql security definer set search_path=public as $$ update room_players set ready=p_ready where room_id=p_room and user_id=auth.uid() $$;

create or replace function pick_seat(p_room uuid,p_seat int) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where id=p_room for update;
  if not is_member(p_room) or r.state is not null or p_seat<0 or p_seat>(case r.mode when '2v2' then 3 else 1 end) then raise exception 'not_allowed'; end if;
  update room_players set seat=p_seat, ready=false where room_id=p_room and user_id=auth.uid();
end $$;

create or replace function kick_player(p_room uuid,p_user uuid) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where id=p_room for update;
  if r.host is distinct from auth.uid() or p_user=r.host or r.state is not null then raise exception 'not_allowed'; end if;
  delete from room_players where room_id=p_room and user_id=p_user;
  update rooms set banned=array_append(banned,p_user) where id=p_room;
end $$;

revoke execute on function set_ready,pick_seat,kick_player from public,anon;
grant execute on function set_ready,pick_seat,kick_player to authenticated;
revoke execute on function enter_room,leave_room,start_match,save_state,send_chat,is_member,can_topic from public,anon;
grant execute on function enter_room,leave_room,start_match,save_state,send_chat,is_member,can_topic to authenticated;
