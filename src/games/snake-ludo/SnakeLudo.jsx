import { useEffect, useRef, useState } from 'react';
import { supabase, ensureSession } from '../../net.js';
import Avatar from '../../components/Avatar.jsx';
import ChatDock from '../../components/ChatDock.jsx';
import '../../components/arena.css';
import './snake.css';

const LADDERS = [[4,25],[13,46],[33,52],[42,63],[50,69],[62,81],[74,92]];
const SNAKES = [[27,5],[40,3],[43,18],[54,31],[66,45],[89,53],[95,72],[99,41]];
const COLORS = ['#e53935','#1e88e5','#fdd835','#2e9e44'];
const ERR = { no_room: 'Room not found. Check the code.', room_full: 'That room is full.', match_started: 'That match has already started.', need_players: 'Waiting for all players to join.' };
const H = typeof window === 'undefined' ? 10 : Math.min(13, Math.max(10, ((innerHeight - 270) / (Math.min(innerWidth, 520) - 8)) * 10));
const xy = (n) => { const r = Math.floor((n - 1) / 10), c = (n - 1) % 10; return [(r % 2 ? 9 - c : c) * 10 + 5, (9.5 - r) * H]; };
const call = async (fn, args) => { await ensureSession(); const r = await supabase.rpc(fn, args); if (r.error) throw r.error; return r.data; };

function Board({ players }) {
  return <svg className="sl-board" viewBox={`0 0 100 ${10 * H}`} style={{ width: `min(100%, calc((100dvh - 270px) * ${10 / H}))`, aspectRatio: `10 / ${H}` }} role="img" aria-label="Snake and ladder board">
    {Array.from({ length: 100 }, (_, i) => { const [x, y] = xy(i + 1); return <g key={i}>
      <rect x={x - 5} y={y - H / 2} width="10" height={H} fill={['#f7df6b','#8fd16a','#fdf3c0','#4fb783'][(i + Math.floor(i / 10)) % 4]} />
      <text x={x - 4.3} y={y - H / 2 + 3.2} fontSize="2.6" fontWeight="700" fill="#183d2b">{i + 1}</text></g>; })}
    {LADDERS.map(([a, b]) => { const [x, y] = xy(a), [u, v] = xy(b), l = Math.hypot(u - x, v - y), dx = (y - v) / l * 1.8, dy = (u - x) / l * 1.8;
      return <g key={a} stroke="#8a4f1d" strokeWidth="1" strokeLinecap="round">
        <path d={`M${x+dx} ${y+dy}L${u+dx} ${v+dy}M${x-dx} ${y-dy}L${u-dx} ${v-dy}`} />
        {Array.from({ length: Math.floor(l / 3.5) }, (_, i) => { const t = (i + 1) * 3.5 / l, p = x + (u - x) * t, q = y + (v - y) * t; return <path key={i} d={`M${p+dx} ${q+dy}L${p-dx} ${q-dy}`} />; })}</g>; })}
    {SNAKES.map(([a, b], i) => { const [x, y] = xy(a), [u, v] = xy(b), mx = (x + u) / 2, my = (y + v) / 2;
      const d = `M${x} ${y}Q${mx+12} ${(y+my)/2} ${mx} ${my}T${u} ${v}`, c = ['#c0392b','#7b3fa0','#1f7a4d','#d9700b'][i % 4];
      return <g key={a} fill="none" strokeLinecap="round"><path d={d} stroke={c} strokeWidth="2.6" /><path d={d} stroke="#ffe9a8" strokeWidth=".7" strokeDasharray="1 2" />
        <circle cx={x} cy={y} r="2.3" fill={c} /><circle cx={x-.8} cy={y-.6} r=".5" fill="#fff" /><circle cx={x+.8} cy={y-.6} r=".5" fill="#fff" /></g>; })}
    {players.map((p, i) => { if (!p.pos) return null; const [x, y] = xy(p.pos);
      return <circle key={p.id} className="sl-token" r="2.4" fill={COLORS[i]} stroke="#fff" strokeWidth=".7" style={{ transform: `translate(${x + (i % 2) * 3 - 1.5}px,${y + (i > 1 ? 2.5 : 0)}px)` }} />; })}
  </svg>;
}

export default function SnakeLudo({ go, code, me }) {
  const [g, setG] = useState(null);
  const [msg, setMsg] = useState('');
  const [join, setJoin] = useState('');
  const [busy, setBusy] = useState(false);
  const [social, setSocial] = useState({ friends: [], recent: [] });
  const [log, setLog] = useState([]);
  const chat = useRef(null);
  const fail = (e) => setMsg(ERR[e.message] || (e.code === 'PGRST202' ? 'Run snake-ludo-system.sql in Supabase first.' : 'Connection problem. Please try again.'));
  const act = async (a) => { setBusy(true); try { setG(await call('snake_act', { p_code: code, p_act: a, p_seq: g?.seq })); setMsg(''); } catch (e) { fail(e); } setBusy(false); };

  useEffect(() => {
    setG(null); setLog([]); setMsg('');
    if (!code || !me.name || !supabase) return;
    let stop, timer, joined;
    const poll = async () => {
      try {
        if (!joined) await call('save_profile', { p_name: me.name, p_avatar: me.avatar });
        const s = await call('snake_act', { p_code: code, p_act: joined ? 'ping' : 'join' });
        joined = true; if (!stop) { setG((o) => (o && o.seq > s.seq ? o : s)); setMsg(''); }
      } catch (e) { if (!stop) fail(e); }
      if (!stop) timer = setTimeout(poll, 1500);
    };
    poll();
    const ch = supabase.channel(`snake:${code}`).on('broadcast', { event: 'chat' }, ({ payload }) => setLog((l) => [...l.slice(-30), payload])).subscribe();
    chat.current = ch;
    return () => { stop = true; clearTimeout(timer); supabase.removeChannel(ch); };
  }, [code, me.name]);

  useEffect(() => { if (me.name && supabase) call('social_state', { p_online: true }).then(setSocial).catch(() => {}); }, [code, me.name]);

  const create = async (cap) => { setBusy(true); try { await call('save_profile', { p_name: me.name, p_avatar: me.avatar }); go(`/snake-ludo/room/${await call('snake_create', { p_cap: cap })}`); } catch (e) { fail(e); } setBusy(false); };
  const say = (text) => { const m = { k: Date.now() + Math.random(), name: me.name, text }; setLog((l) => [...l, m]); chat.current?.send({ type: 'broadcast', event: 'chat', payload: m }); };
  const link = `${location.origin}/snake-ludo/room/${code}`;
  const share = () => (navigator.share ? navigator.share({ url: link }) : navigator.clipboard.writeText(link).then(() => setMsg('Link copied.'))).catch(() => {});
  const mine = g?.status === 'playing' && g.players[g.turn]?.id === g.me;
  const leave = () => { if (g) call('snake_act', { p_code: code, p_act: 'leave' }).catch(() => {}); go('/'); };

  return <main className="sl">
    <header><button onClick={leave} aria-label="Back to home">←</button><h1>Snake &amp; Ladder</h1><span>{code}</span></header>
    {(msg || !supabase) && <p role="status">{msg || 'Online play needs your Supabase settings.'}</p>}
    {!code && <section>
      <h2>Create a room</h2>
      <div className="sl-row">{[2, 3, 4].map((n) => <button key={n} disabled={busy || !me.name} onClick={() => create(n)}>{n} players</button>)}</div>
      <h2>Join a room</h2>
      <div className="sl-row"><input aria-label="Room code" placeholder="Room code" value={join} onChange={(e) => setJoin(e.target.value)} />
        <button disabled={!join.trim()} onClick={() => go(`/snake-ludo/room/${join.trim().split('/').pop().toUpperCase()}`)}>Join</button></div>
      <h2>Your friends</h2>
      <p>{social.friends.map((f) => f.name).join(', ') || 'No friends yet.'}</p>
      <h2>Recent players</h2>
      <p>{social.recent.map((f) => f.name).join(', ') || 'No recent players yet.'}</p>
    </section>}
    {code && g && <>
      {g.status === 'waiting' && <section>
        <p>{g.players.length} of {g.cap} players joined.</p>
        <div className="sl-row"><button onClick={() => navigator.clipboard.writeText(link).then(() => setMsg('Link copied.'))}>Copy link</button><button onClick={share}>Share link</button></div>
        <div className="sl-row">{social.friends.map((f) => <button key={f.id} onClick={() => call('snake_invite', { p_code: code, p_user: f.id }).then(() => setMsg('Invitation sent.')).catch(fail)}>Invite {f.name}</button>)}</div>
        {g.host === g.me && <button disabled={busy || g.players.length < g.cap} onClick={() => act('start')}>Start game</button>}
      </section>}
      {g.status === 'finished' && <section className="sl-win">
        <Avatar id={g.players.find((p) => p.id === g.winner)?.avatar} size={72} />
        <h2>🏆 {g.players.find((p) => p.id === g.winner)?.name} wins! Congratulations!</h2>
        <p>{[...g.players].sort((a, b) => b.pos - a.pos).map((p) => `${p.name}: ${p.pos}`).join(', ')}</p>
        <div className="sl-row">{g.host === g.me ? <button onClick={() => act('start')}>Play again</button> : <p>The host can start a rematch.</p>}<button onClick={leave}>Return home</button></div>
      </section>}
      <Board players={g.players} />
      <div className="sl-bar">
        {g.players.map((p, i) => { const turn = g.status === 'playing' && g.turn === i; return <div key={p.id} className={`sl-p${turn ? ' on' : ''}`} style={{ gridColumn: i % 2 ? 3 : 1, gridRow: i < 2 ? 1 : 2, borderColor: COLORS[i] }}>
          <span className="sl-av"><Avatar id={p.avatar} size={36} /></span>
          <span><b>{p.name}</b><small>Square {p.pos}{p.left ? ', left' : p.online ? '' : ', offline'}</small></span></div>; })}
        <div className="sl-mid">
          <button className={`sl-die${mine ? ' ready' : ''}`} disabled={!mine || busy} onClick={() => act('roll')} aria-label={`Roll dice. Last roll ${g.dice || 'none'}`}><span key={g.seq}>{g.dice ? '⚀⚁⚂⚃⚄⚅'[g.dice - 1] : '🎲'}</span></button>
          <small>{mine ? 'Tap to roll' : g.status === 'playing' ? 'Wait' : ''}</small>
        </div>
      </div>
      {g.players.filter((p) => p.id !== g.me && !social.friends.some((f) => f.id === p.id)).map((p) => <button key={p.id} onClick={() => call('friend_action', { p_action: 'request', p_user: p.id }).then(() => setMsg('Friend request sent.')).catch(fail)}>Add {p.name}</button>)}
      <ChatDock log={log} onSend={say} />
    </>}
  </main>;
}

export function SnakeInvite({ go, me }) {
  const [inv, setInv] = useState(null);
  useEffect(() => { if (!me.name || !supabase) return; const t = setInterval(() => document.visibilityState === 'visible' && call('snake_inbox').then(setInv).catch(() => {}), 5000); return () => clearInterval(t); }, [me.name]);
  if (!inv) return null;
  const done = (yes) => { call('snake_inbox', { p_dismiss: inv.code }).catch(() => {}); setInv(null); if (yes) go(`/snake-ludo/room/${inv.code}`); };
  return <div className="modal invite"><div><h2>{inv.name}</h2><p>Invited you to Snake &amp; Ladder</p><button onClick={() => done(true)}>Accept</button><button onClick={() => done(false)}>Decline</button></div></div>;
}
