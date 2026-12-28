-- Run AFTER supabase-setup.sql. Safe to run again; no data is dropped.
create table if not exists guest_profiles(id uuid primary key, name text not null check(length(name) between 1 and 14), avatar int not null default 0, code text unique not null default substr(md5(gen_random_uuid()::text),1,8), online boolean not null default true, last_seen timestamptz not null default now(), matches int not null default 0);
create table if not exists friendships(a uuid references guest_profiles, b uuid references guest_profiles, accepted boolean not null default false, primary key(a,b), check(a<>b));
create unique index if not exists friend_pair on friendships(least(a,b), greatest(a,b));
create table if not exists blocked_players(blocker uuid references guest_profiles, blocked uuid references guest_profiles, primary key(blocker,blocked));
create table if not exists recent_players(owner uuid references guest_profiles, other uuid references guest_profiles, mode text, games int not null default 1, at timestamptz not null default now(), primary key(owner,other));
create table if not exists game_invites(id uuid primary key default gen_random_uuid(), sender uuid not null references guest_profiles, recipient uuid not null references guest_profiles, room_id uuid not null references rooms on delete cascade, status text not null default 'pending', expires_at timestamptz not null default now()+interval '2 minutes', unique(sender,recipient,room_id));
create table if not exists notifications(id bigint generated always as identity primary key, user_id uuid not null references guest_profiles, actor uuid not null references guest_profiles, type text not null, read boolean not null default false);
create index if not exists notes_user on notifications(user_id) where not read;

-- No direct access at all: the app uses only the functions below.
do $$ declare t text; begin foreach t in array array['guest_profiles','friendships','blocked_players','recent_players','game_invites','notifications'] loop
  execute format('alter table %I enable row level security', t); execute format('revoke all on %I from public, anon, authenticated', t); end loop; end $$;
drop policy if exists carrom_user on realtime.messages;
create policy carrom_user on realtime.messages for select to authenticated using (realtime.topic() = 'user:'||auth.uid());

create or replace function social_ping(u uuid) returns void language plpgsql security definer set search_path=public as $$ begin perform realtime.send('{}'::jsonb,'social','user:'||u,true); end $$;
create or replace function social_note(u uuid,t text) returns void language plpgsql security definer set search_path=public as $$ begin insert into notifications(user_id,actor,type) values(u,auth.uid(),t); perform social_ping(u); end $$;
create or replace function is_blocked(x uuid,y uuid) returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from blocked_players where (blocker,blocked) in ((x,y),(y,x))) $$;
create or replace function are_friends(x uuid,y uuid) returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from friendships where accepted and (a,b) in ((x,y),(y,x))) $$;

create or replace function save_profile(p_name text,p_avatar int) returns void language plpgsql security definer set search_path=public as $$ begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into guest_profiles(id,name,avatar) values(auth.uid(),left(trim(p_name),14),p_avatar) on conflict(id) do update set name=excluded.name, avatar=excluded.avatar;
end $$;

-- action: request (also accepts an incoming one), remove (also reject/cancel), block, unblock
create or replace function friend_action(p_action text,p_user uuid default null,p_code text default null) returns void language plpgsql security definer set search_path=public as $$
declare me uuid:=auth.uid(); u uuid;
begin
  select id into u from guest_profiles where id=p_user or code=lower(trim(p_code));
  if u is null or u=me or not exists(select 1 from guest_profiles where id=me) then raise exception 'player_not_found'; end if;
  if p_action='request' then
    if is_blocked(me,u) then raise exception 'not_allowed'; end if;
    update friendships set accepted=true where a=u and b=me and not accepted;
    if found then perform social_note(u,'accepted'); return; end if;
    insert into friendships(a,b) values(me,u) on conflict do nothing;
    if found then perform social_note(u,'request'); end if;
  elsif p_action in ('remove','block') then
    delete from friendships where (a,b) in ((me,u),(u,me));
    delete from game_invites where (sender,recipient) in ((me,u),(u,me));
    if p_action='block' then insert into blocked_players values(me,u) on conflict do nothing; end if;
    perform social_ping(u);
  elsif p_action='unblock' then delete from blocked_players where blocker=me and blocked=u;
  end if;
end $$;

create or replace function send_invite(p_user uuid,p_room uuid) returns void language plpgsql security definer set search_path=public as $$
declare r rooms; me uuid:=auth.uid();
begin
  select * into r from rooms where id=p_room;
  if r.id is null or not is_member(p_room) or not are_friends(me,p_user) or is_blocked(me,p_user) then raise exception 'not_allowed'; end if;
  if r.state is not null then raise exception 'match_started'; end if;
  if (select count(*) from room_players where room_id=p_room) >= (case r.mode when '2v2' then 4 else 2 end) then raise exception 'room_full'; end if;
  insert into game_invites(sender,recipient,room_id) values(me,p_user,p_room)
    on conflict(sender,recipient,room_id) do update set status='pending', expires_at=now()+interval '2 minutes' where game_invites.status<>'pending' or game_invites.expires_at<now();
  if not found then raise exception 'already_invited'; end if;
  perform social_ping(p_user);
end $$;

create or replace function answer_invite(p_id uuid,p_accept boolean) returns text language plpgsql security definer set search_path=public as $$
declare i game_invites; r rooms; p guest_profiles;
begin
  select * into i from game_invites where id=p_id and recipient=auth.uid() for update;
  if i.id is null or i.status<>'pending' or i.expires_at<now() then raise exception 'invite_expired'; end if;
  if not are_friends(i.sender,i.recipient) then raise exception 'not_allowed'; end if;
  select * into r from rooms where id=i.room_id;
  if p_accept then
    if not exists(select 1 from room_players where room_id=r.id and user_id=i.sender) then raise exception 'room_closed'; end if;
    select * into p from guest_profiles where id=auth.uid();
    perform enter_room(r.token,false,r.mode,r.timer,p.name,p.avatar);
  end if;
  update game_invites set status=case when p_accept then 'accepted' else 'declined' end where id=p_id;
  perform social_note(i.sender, case when p_accept then 'joined' else 'declined' end);
  return case when p_accept then r.token end;
end $$;

-- Heartbeat plus everything the app may see about the caller.
create or replace function social_state(p_online boolean default true) returns jsonb language plpgsql security definer set search_path=public as $$
declare me uuid:=auth.uid(); was boolean; res jsonb;
begin
  select online and last_seen>now()-interval '60 seconds' into was from guest_profiles where id=me;
  if was is null then return null; end if;
  update guest_profiles set online=p_online, last_seen=now() where id=me;
  if was<>p_online then perform social_ping(case when a=me then b else a end) from friendships where accepted and me in (a,b); end if;
  with people as (select id, jsonb_build_object('id',id,'name',name,'avatar',avatar,'code',code) j, online and last_seen>now()-interval '60 seconds' live, last_seen from guest_profiles)
  select jsonb_build_object(
    'me',(select j||jsonb_build_object('matches',g.matches) from people join guest_profiles g using(id) where id=me),
    'friends',(select coalesce(jsonb_agg(p.j||jsonb_build_object('online',p.live,'seen',p.last_seen) order by p.live desc,p.last_seen desc),'[]') from friendships f join people p on p.id=case when f.a=me then f.b else f.a end where f.accepted and me in (f.a,f.b)),
    'incoming',(select coalesce(jsonb_agg(p.j),'[]') from friendships f join people p on p.id=f.a where f.b=me and not f.accepted),
    'outgoing',(select coalesce(jsonb_agg(p.j),'[]') from friendships f join people p on p.id=f.b where f.a=me and not f.accepted),
    'recent',(select coalesce(jsonb_agg(p.j||jsonb_build_object('mode',x.mode,'games',x.games,'at',x.at) order by x.at desc),'[]') from recent_players x join people p on p.id=x.other where x.owner=me and not is_blocked(me,x.other)),
    'blocked',(select coalesce(jsonb_agg(p.j),'[]') from blocked_players k join people p on p.id=k.blocked where k.blocker=me),
    'invites',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'from',p.j,'mode',r.mode,'expires',i.expires_at)),'[]') from game_invites i join people p on p.id=i.sender join rooms r on r.id=i.room_id where i.recipient=me and i.status='pending' and i.expires_at>now()),
    'notes',(select coalesce(jsonb_agg(jsonb_build_object('type',n.type,'name',p.j->>'name')),'[]') from notifications n join people p on p.id=n.actor where n.user_id=me and not n.read)
  ) into res;
  update notifications set read=true where user_id=me and not read;
  return res;
end $$;

-- Records players when a match (or rematch) actually starts.
create or replace function record_match() returns trigger language plpgsql security definer set search_path=public as $$ begin
  update guest_profiles set matches=matches+1 where id in (select user_id from room_players where room_id=new.id);
  insert into recent_players(owner,other,mode) select x.user_id,y.user_id,new.mode from room_players x join room_players y on x.room_id=y.room_id and x.user_id<>y.user_id
    where x.room_id=new.id and x.user_id in (select id from guest_profiles) and y.user_id in (select id from guest_profiles)
    on conflict(owner,other) do update set games=recent_players.games+1, at=now(), mode=excluded.mode;
  return new;
end $$;
drop trigger if exists record_match on rooms;
create trigger record_match after update of state on rooms for each row when ((old.state is null or old.state->>'winner' is not null) and new.state is not null and new.state->>'winner' is null) execute function record_match();

revoke execute on function social_ping,social_note,is_blocked,are_friends,record_match,save_profile,friend_action,send_invite,answer_invite,social_state from public,anon,authenticated;
grant execute on function save_profile,friend_action,send_invite,answer_invite,social_state to authenticated;
