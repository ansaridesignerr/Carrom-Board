-- Run ONCE in your existing Supabase SQL Editor, after the friends SQL. Deletes nothing.
begin;
create table if not exists snake_rooms(code text primary key, host uuid not null, cap int not null check(cap in(2,3,4)),
 status text not null default 'waiting', players jsonb not null, turn int not null default 0, dice int, winner uuid,
 seq int not null default 0, moves jsonb not null default '[]', created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists snake_invites(code text references snake_rooms on delete cascade, sender uuid not null, recipient uuid not null,
 expires timestamptz not null, primary key(code,recipient));
alter table snake_rooms enable row level security;
alter table snake_invites enable row level security;

create or replace function snake_create(p_cap int) returns text language plpgsql security definer set search_path=public as $$
declare c text; me uuid:=auth.uid();
begin
 if not exists(select 1 from guest_profiles where id=me) then raise exception 'not_allowed'; end if;
 c:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 insert into snake_rooms(code,host,cap,players) values(c,me,p_cap,jsonb_build_array(jsonb_build_object('id',me,'pos',0,'seen',now())));
 return c;
end $$;

-- one function for join, heartbeat, start/rematch, roll and leave; the row lock stops double moves
create or replace function snake_act(p_code text,p_act text,p_seq int default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare r snake_rooms; me uuid:=auth.uid(); i int; n int; d int; a int; b int; k int; mine int;
 jump jsonb:='{"4":25,"13":46,"33":52,"42":63,"50":69,"62":81,"74":92,"27":5,"40":3,"43":18,"54":31,"66":45,"89":53,"95":72,"99":41}';
begin
 select * into r from snake_rooms where code=upper(p_code) for update;
 if r.code is null then raise exception 'no_room'; end if;
 n:=jsonb_array_length(r.players);
 select ord-1 into mine from jsonb_array_elements(r.players) with ordinality t(e,ord) where (e->>'id')::uuid=me;
 if mine is null then
  if p_act<>'join' then raise exception 'not_allowed'; end if;
  if r.status<>'waiting' then raise exception 'match_started'; end if;
  if n>=r.cap then raise exception 'room_full'; end if;
  if not exists(select 1 from guest_profiles where id=me) then raise exception 'not_allowed'; end if;
  r.players:=r.players||jsonb_build_object('id',me,'pos',0,'seen',now()); mine:=n; n:=n+1;
 end if;
 r.players:=jsonb_set(r.players,array[mine::text,'seen'],to_jsonb(now()));
 if p_act='join' then r.players:=jsonb_set(r.players,array[mine::text],(r.players->mine)-'left');
 elsif p_act='start' then
  if me<>r.host or r.status='playing' then raise exception 'not_allowed'; end if;
  select jsonb_agg(e||'{"pos":0}' order by ord) into r.players from jsonb_array_elements(r.players) with ordinality t(e,ord) where not coalesce((e->>'left')::boolean,false);
  n:=jsonb_array_length(r.players);
  if n<>r.cap then raise exception 'need_players'; end if;
  r.status:='playing'; r.turn:=0; r.dice:=null; r.winner:=null; r.moves:='[]'; r.seq:=r.seq+1;
 elsif p_act='roll' then
  if r.status<>'playing' or r.turn<>mine or p_seq is distinct from r.seq then raise exception 'not_your_turn'; end if;
  d:=1+floor(random()*6); a:=(r.players->mine->>'pos')::int;
  b:=case when a=0 then (case when d=6 then 1 else 0 end) when a+d>100 then a else a+d end;
  b:=coalesce((jump->>b::text)::int,b);
  r.players:=jsonb_set(r.players,array[mine::text,'pos'],to_jsonb(b));
  r.dice:=d; r.seq:=r.seq+1; r.moves:=r.moves||jsonb_build_object('p',mine,'d',d,'from',a,'to',b);
  if b=100 then r.status:='finished'; r.winner:=me; else r.turn:=(r.turn+1)%n; end if;
 elsif p_act='leave' then
  if r.status='waiting' and me<>r.host then
   select coalesce(jsonb_agg(e),'[]') into r.players from jsonb_array_elements(r.players) e where (e->>'id')::uuid<>me;
  else r.players:=jsonb_set(r.players,array[mine::text,'left'],'true'); end if;
  r.seq:=r.seq+1;
 end if;
 -- skip players who left or were offline for 45s
 if r.status='playing' then
  n:=jsonb_array_length(r.players);
  select count(*),min(ord-1) into k,i from jsonb_array_elements(r.players) with ordinality t(e,ord) where not coalesce((e->>'left')::boolean,false);
  if k=1 then r.status:='finished'; r.winner:=(r.players->i->>'id')::uuid; r.seq:=r.seq+1;
  else for i in 1..n loop
    exit when not coalesce((r.players->r.turn->>'left')::boolean,false) and (r.players->r.turn->>'seen')::timestamptz>now()-interval '45 seconds';
    r.turn:=(r.turn+1)%n; r.seq:=r.seq+1;
  end loop; end if;
 end if;
 if r.status='finished' and p_act in('roll','leave') then
  insert into recent_players(owner,other,mode) select (x->>'id')::uuid,(y->>'id')::uuid,'Snake & Ladder'
   from jsonb_array_elements(r.players) x, jsonb_array_elements(r.players) y where x->>'id'<>y->>'id'
   on conflict(owner,other) do update set games=recent_players.games+1, mode=excluded.mode, at=now();
 end if;
 update snake_rooms set players=r.players,status=r.status,turn=r.turn,dice=r.dice,winner=r.winner,seq=r.seq,moves=r.moves,updated_at=now() where code=r.code;
 return jsonb_build_object('me',me,'code',r.code,'host',r.host,'cap',r.cap,'status',r.status,'turn',r.turn,'dice',r.dice,'winner',r.winner,'seq',r.seq,
  'players',(select jsonb_agg(e||jsonb_build_object('name',g.name,'avatar',g.avatar,'online',(e->>'seen')::timestamptz>now()-interval '10 seconds') order by ord)
   from jsonb_array_elements(r.players) with ordinality t(e,ord) join guest_profiles g on g.id=(e->>'id')::uuid));
end $$;

create or replace function snake_invite(p_code text,p_user uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not are_friends(auth.uid(),p_user) or is_blocked(auth.uid(),p_user) or not exists(select 1 from snake_rooms where code=p_code and status='waiting'
   and players @> jsonb_build_array(jsonb_build_object('id',auth.uid()))) then raise exception 'not_allowed'; end if;
 insert into snake_invites values(p_code,auth.uid(),p_user,now()+interval '2 minutes')
  on conflict(code,recipient) do update set sender=excluded.sender, expires=excluded.expires;
end $$;

create or replace function snake_inbox(p_dismiss text default null) returns jsonb language plpgsql security definer set search_path=public as $$
begin
 delete from snake_invites where recipient=auth.uid() and (code=p_dismiss or expires<now());
 return (select jsonb_build_object('code',i.code,'name',g.name) from snake_invites i join guest_profiles g on g.id=i.sender where i.recipient=auth.uid() limit 1);
end $$;

revoke all on function snake_create(int),snake_act(text,text,int),snake_invite(text,uuid),snake_inbox(text) from public,anon;
grant execute on function snake_create(int),snake_act(text,text,int),snake_invite(text,uuid),snake_inbox(text) to authenticated;
commit;
