import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { newToken } from '../roomCode.js';
import Avatar from '../components/Avatar.jsx';
import { supabase, ensureSession } from '../net.js';

const Ctx = createContext({ show: () => {}, lobby: () => {}, badge: 0 });
export const useSocial = () => useContext(Ctx);
const ERR = { player_not_found: 'Player not found.', already_invited: 'Invitation already sent.', invite_expired: 'This invitation has expired.', room_full: 'That room is full.', room_closed: 'That room is closed.', match_started: 'That match has already started.', removed: 'The host removed you from that room.', not_allowed: 'That is not allowed.' };
const NOTE = { request: 'sent you a friend request', accepted: 'accepted your friend request', joined: 'accepted your invitation', declined: 'declined your invitation' };

export default function Social({ children, me, setMe, enter, room, setRoom }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('Friends');
  const [toast, setToast] = useState('');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(me.avatar);
  const [problem, setProblem] = useState('');
  const [isNew, setNew] = useState(!me.name);
  const [code, setCode] = useState('');
  const [roomId, setRoomId] = useState(null);
  const invitee = useRef(null);
  const say = (t) => { setToast(t); setTimeout(() => setToast(''), 3500); };
  const rpc = async (fn, args) => {
    const res = await supabase.rpc(fn, args);
    if (res.error) say(ERR[res.error.message] || 'Something went wrong. Please try again.');
    return res;
  };
  const load = async (online = document.visibilityState === 'visible') => {
    const { data: d, error } = await supabase.rpc('social_state', { p_online: online });
    if (error || !d) return;
    setData(d);
    if (d.notes.length) say(d.notes.map((n) => `${n.name} ${NOTE[n.type]}`).join('. '));
  };

  useEffect(() => {
    if (!supabase || !me.name) return;
    let channel, timer, retry, tries = 0, stop = false;
    const vis = () => load();
    const start = async () => {
      try {
        const session = await ensureSession();
        const saved = await supabase.rpc('save_profile', { p_name: me.name, p_avatar: me.avatar });
        if (saved.error?.code === 'PGRST202') return setProblem('Friends database is not set up. Run supabase-friends-system.sql in the Supabase SQL Editor.');
        // save_profile writes the same values each time, so repeating it is safe.
        if (saved.error) throw saved.error;
        if (stop) return;
        setProblem(''); load();
        await supabase.realtime.setAuth(session.access_token);
        channel = supabase.channel(`user:${session.user.id}`, { config: { private: true } });
        channel.on('broadcast', { event: 'social' }, () => load()).subscribe((s) => s === 'SUBSCRIBED' && load());
        timer = setInterval(() => document.visibilityState === 'visible' && load(), 25000);
        document.addEventListener('visibilitychange', vis);
      } catch {
        if (!stop && tries < 4) retry = setTimeout(start, 2000 * 2 ** tries++);
        else say('Friends are unavailable right now.');
      }
    };
    const delay = setTimeout(start, 800);
    return () => { stop = true; clearTimeout(delay); clearTimeout(retry); clearInterval(timer); document.removeEventListener('visibilitychange', vis); if (channel) supabase.removeChannel(channel); };
  }, [me.name, me.avatar]);

  const act = async (action, p, extra) => { await rpc('friend_action', { p_action: action, p_user: p?.id, ...extra }); load(); };
  const send = async (id, rid) => { if (!(await rpc('send_invite', { p_user: id, p_room: rid })).error) say('Invitation sent.'); };
  const lobby = (rid) => { setRoomId(rid); if (rid && invitee.current) { send(invitee.current, rid); invitee.current = null; } };
  const invite = (id, mode) => {
    if (roomId) return send(id, roomId);
    invitee.current = id; setOpen(false); setRoom({ ...room, mode }); enter(newToken(), true);
  };
  const answer = async (i, yes) => {
    const inRoom = location.pathname.startsWith('/room/');
    if (yes && inRoom && !confirm('Leave your current room and join this game?')) return;
    const res = await rpc('answer_invite', { p_id: i.id, p_accept: yes });
    if (!res.error && yes) { if (roomId) await supabase.rpc('leave_room', { p_room: roomId }); setOpen(false); enter(res.data, false); }
    load();
  };

  const is = (list, p) => data?.[list].some((x) => x.id === p.id);
  const card = (p, extra) => (
    <div className="pcard" key={p.id}>
      <Avatar id={p.avatar} size={40} />
      <span><b>{p.name}</b><small>{extra}</small></span>
      {is('friends', p) ? <>
        {data.friends.find((f) => f.id === p.id).online && (roomId ? <button onClick={() => invite(p.id)}>Invite</button> : <><button onClick={() => invite(p.id, '1v1')}>1v1</button><button onClick={() => invite(p.id, '2v2')}>2v2</button></>)}
        <button aria-label="Remove friend" onClick={() => confirm(`Remove ${p.name}?`) && act('remove', p)}>✕</button></>
        : is('incoming', p) ? <><button onClick={() => act('request', p)}>Accept</button><button onClick={() => act('remove', p)}>Reject</button></>
          : is('outgoing', p) ? <button onClick={() => act('remove', p)}>Cancel request</button>
            : <button onClick={() => act('request', p)}>Add friend</button>}
      <button aria-label="Block player" onClick={() => confirm(`Block ${p.name}?`) && act('block', p)}>🚫</button>
    </div>
  );
  const lists = data && {
    Friends: data.friends.map((p) => card(p, p.online ? '🟢 Online' : `⚪ Last seen ${new Date(p.seen).toLocaleDateString()}`)),
    Requests: [...data.incoming.map((p) => card(p, 'Wants to be friends')), ...data.outgoing.map((p) => card(p, 'Request sent'))],
    Recent: data.recent.map((p) => card(p, `${p.mode}, ${p.games} played, ${new Date(p.at).toLocaleDateString()}`)),
  };
  const picker = (value, set) => <div className="avatars">{Array.from({ length: 12 }, (_, i) => <button key={i} aria-pressed={value === i} onClick={() => set(i)}><Avatar id={i} size={40} /></button>)}</div>;
  const inv = data?.invites.find((i) => new Date(i.expires) > Date.now());

  return (
    <Ctx.Provider value={{ show: (t) => { setTab(typeof t === 'string' ? t : 'Friends'); setOpen(true); if (supabase) load(); }, lobby,
      add: async (id) => { await act('request', { id }); say('Friend request sent.'); },
      canAdd: (id) => !!data && !['friends', 'outgoing'].some((l) => is(l, { id })), badge: data?.incoming.length || 0 }}>
      {children}
      {isNew && !location.pathname.startsWith('/practice') && <div className="modal"><div>
        <h2>Welcome to Carrom Club</h2>
        <input placeholder="Your name" aria-label="Your name" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
        {picker(avatar, setAvatar)}
        <button disabled={!name.trim()} onClick={() => { setMe({ name: name.trim(), avatar }); setNew(false); }}>Let’s play</button>
      </div></div>}
      {open && tab === 'Me' && <div className="modal" onClick={(e) => e.target === e.currentTarget && setOpen(false)}><div className="panel">
        <h2>My profile</h2>
        <Avatar id={me.avatar} size={80} />
        <input aria-label="Display name" maxLength={14} defaultValue={me.name} onBlur={(e) => e.target.value.trim() && setMe({ ...me, name: e.target.value.trim() })} />
        {picker(me.avatar, (i) => setMe({ ...me, avatar: i }))}
        {data && <button onClick={() => navigator.clipboard.writeText(data.me.code).then(() => say('Code copied.'))}>Friend code: {data.me.code} (copy)</button>}
        <button className="green" onClick={() => setOpen(false)}>Done</button>
      </div></div>}
      {open && tab !== 'Me' && <div className="modal" onClick={(e) => e.target === e.currentTarget && setOpen(false)}><div className="panel">
        <button onClick={() => setOpen(false)}>✕ Close</button>
        <div className="row">{['Friends', 'Requests', 'Recent'].map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
        {!data ? <p>{problem || 'Connecting…'}</p> : <>          {tab === 'Friends' && <div className="row"><input placeholder="Friend code" aria-label="Friend code" value={code} onChange={(e) => setCode(e.target.value)} /><button disabled={!code.trim()} onClick={() => { act('request', null, { p_code: code }); setCode(''); }}>Add</button></div>}
          {tab === 'Friends' && <small>{data.friends.length} friends</small>}
          {tab === 'Friends' && data.blocked.map((p) => <button key={p.id} onClick={() => act('unblock', p)}>Unblock {p.name}</button>)}
          {lists[tab].length ? lists[tab] : <p>{{ Friends: 'No friends yet. Add someone you have played with.', Requests: 'No pending requests.', Recent: 'Play a match and your partners appear here.' }[tab]}</p>}
        </>}
      </div></div>}
      {inv && <div className="modal invite"><div>
        <Avatar id={inv.from.avatar} size={72} />
        <h2>{inv.from.name}</h2><p>Invited you to play Carrom! ({inv.mode})</p><small>Expires within 2 minutes.</small>
        <button onClick={() => answer(inv, true)}>Accept</button><button onClick={() => answer(inv, false)}>Decline</button>
      </div></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
