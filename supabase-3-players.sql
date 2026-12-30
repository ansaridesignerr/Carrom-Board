-- Lets a team room start with 3 players (2 vs 1). Run once; safe to run again.
create or replace function start_match(p_room uuid,p_state jsonb) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where id=p_room for update;
  if r.host is distinct from auth.uid() then raise exception 'host_only'; end if;
  if (select count(*) from room_players where room_id=p_room) < (case r.mode when '2v2' then 3 else 2 end) then raise exception 'not_enough_players'; end if;
  if exists(select 1 from room_players where room_id=p_room and user_id<>r.host and not ready) then raise exception 'not_ready'; end if;
  if r.state is not null and r.state->>'winner' is null then raise exception 'match_running'; end if;
  update rooms set state=jsonb_set(p_state,'{v}',to_jsonb(r.version+1)), version=r.version+1, updated_at=now() where id=p_room;
end $$;
