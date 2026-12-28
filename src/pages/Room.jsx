import { useEffect, useRef, useState } from 'react';
import { draw } from '../components/Board.jsx';
import Avatar from '../components/Avatar.jsx';
import ChatDock from '../components/ChatDock.jsx';
import { supabase } from '../net.js';
import { prefs, beep } from '../sound.js';
import { Menu, Invite, Winner } from '../components/Extras.jsx';
import { EMOJIS } from '../config/brand.js';
import { PHYS, newState, startShot, step, resolve, finish, sideOf, strikerPos, blocked } from '../game/engine.js';

const ERRORS = { room_not_found: 'This invite link is invalid or has expired.', room_full: 'This room is full.', removed: 'The host removed you from this room.', match_started: 'This match has already started.' };

export default function Room({ go, me, room, token, create }) {
  const local = !token;
  const [id, setId] = useState(local ? 'p1' : '');
  const [info, setInfo] = useState(null);
  const [online, setOnline] = useState([]);
  const [error, setError] = useState('');
  const [floats, setFloats] = useState([]);
  const roomId = useRef(null), cooled = useRef(0);
  const [people, setPeople] = useState(local ? [{ id: 'p1', ...me }, { id: 'p2', name: 'Player 2', avatar: 5 }] : []);
  const [match, setMatch] = useState(null);
  const [log, setLog] = useState([]);
  const [power, setPower] = useState(55);
  const [left, setLeft] = useState(room.timer);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(local ? 'SUBSCRIBED' : 'CONNECTING');
  const game = useRef(null), sim = useRef(null), next = useRef(null), aim = useRef({ u: 0, a: null }), ch = useRef(null), canvas = useRef(null), sent = useRef(0);

  const send = (event, payload) => ch.current?.send({ type: 'broadcast', event, payload });
  const apply = (s) => { game.current = { ...game.current, state: s }; sim.current = next.current = null; aim.current = { u: 0, a: null }; setBusy(false); setMatch(game.current); };
  const begin = (m) => { game.current = m; sim.current = next.current = null; aim.current = { u: 0, a: null }; setBusy(false); setMatch(m); };
  const run = (shot) => { const g = game.current; sim.current = { ...startShot(g.state, shot.from, shot.angle, shot.power), mine: local || shot.mine }; setBusy(true); beep(180); };

  const float = (e, name) => { const k = Math.random(); setFloats((f) => [...f.slice(-7), { k, e, name, x: 10 + Math.random() * 70 }]); setTimeout(() => setFloats((f) => f.filter((q) => q.k !== k)), 2500); };
  const load = async (force) => {
    const rid = roomId.current;
    if (!rid) return;
    const [r, p, m] = await Promise.all([
      supabase.from('rooms').select('host,mode,timer,state,version').eq('id', rid).single(),
      supabase.from('room_players').select('*').eq('room_id', rid).order('seat'),
      supabase.from('chat_messages').select('*').eq('room_id', rid).order('id', { ascending: false }).limit(50),
    ]);
    if (r.error?.code === 'PGRST116') return setError(ERRORS.removed);
    if (r.error || p.error) return;
    const seats = p.data.map((x) => ({ id: x.user_id, name: x.nickname, avatar: x.avatar, seat: x.seat, ready: x.ready }));
    setInfo(r.data); setPeople(seats);
    if (m.data) setLog(m.data.reverse().map((x) => ({ name: x.nickname, text: x.body, k: x.id })));
    const st = r.data.state;
    if (!st) return;
    const nextMatch = { seats, timer: r.data.timer, state: st };
    if (!game.current || force) return begin(nextMatch);
    if (st.v <= game.current.state.v) return;
    if (!sim.current || sim.current.done || document.hidden) return apply(st);
    next.current = st;
  };
  const act = async (fn, args = {}) => {
    const { error: e } = await supabase.rpc(fn, { p_room: roomId.current, ...args });
    if (e) alert('That did not work. Please try again.');
    await load(); send('changed', {});
  };
  const save = async (n) => {
    if (local) return;
    const { error: e } = await supabase.rpc('save_state', { p_room: roomId.current, p_state: n, p_version: n.v - 1 });
    if (e) await load(true); else send('changed', {});
  };

  useEffect(() => {
    if (local || !supabase) return;
    let channel, poll, closed = false;
    (async () => {
      let { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        const res = await supabase.auth.signInAnonymously();
        if (res.error) return setError('Guest sign-in failed. Enable Anonymous sign-ins in Supabase.');
        session = res.data.session;
      }
      const uid = session.user.id;
      const res = await supabase.rpc('enter_room', { p_token: token, p_create: !!create, p_mode: room.mode, p_timer: room.timer, p_name: me.name, p_avatar: me.avatar });
      if (res.error) return setError(ERRORS[res.error.message] || 'Could not open the room. Check the database setup.');
      if (closed) return;
      roomId.current = res.data; setId(uid);
      await supabase.realtime.setAuth(session.access_token);
      channel = supabase.channel(`room:${res.data}`, { config: { private: true, presence: { key: uid } } });
      ch.current = channel;
      channel.on('presence', { event: 'sync' }, () => setOnline(Object.keys(channel.presenceState())))
        .on('broadcast', { event: 'changed' }, () => load())
        .on('broadcast', { event: 'aim' }, ({ payload }) => { aim.current = payload; })
        .on('broadcast', { event: 'shot' }, ({ payload }) => game.current && !sim.current && run({ ...payload, mine: false }))
        .on('broadcast', { event: 'emoji' }, ({ payload }) => EMOJIS.includes(payload.e) && float(payload.e, payload.name))
        .subscribe(async (st) => {
          setStatus(st);
          if (st !== 'SUBSCRIBED') return;
          await channel.track({ at: Date.now() });
          await load(); send('changed', {});
        });
      poll = setInterval(() => load(), 5000);
    })();
    return () => { closed = true; clearInterval(poll); if (channel) supabase.removeChannel(channel); };
  }, []);

  const host = local ? null : info && { id: info.host, mode: info.mode, timer: info.timer };
  const size = local ? 2 : host?.mode === '2v2' ? 4 : 2;
  const seats = match?.seats || people.slice(0, size);
  const s = match?.state;
  const mySeat = local ? s?.turn ?? 0 : seats.findIndex((p) => p.id === id);
  const view = local || mySeat < 0 ? 0 : sideOf(mySeat, seats.length);
  const myTurn = s && s.winner === null && !busy && mySeat === s.turn;
  const start = async () => {
    if (local) { const m = { seats: people, timer: room.timer, state: newState() }; m.state.v = (game.current?.state.v || 0) + 1; return begin(m); }
    const { error: e } = await supabase.rpc('start_match', { p_room: roomId.current, p_state: newState() });
    if (!e) { await load(); send('changed', {}); }
  };
  useEffect(() => { if (local) start(); }, []);
  useEffect(() => {
    if (!s || busy || s.winner !== null) return;
    const end = Date.now() + match.timer * 1000;
    const t = setInterval(() => {
      const sec = Math.ceil((end - Date.now()) / 1000);
      setLeft(Math.max(0, sec));
      const away = !local && !online.includes(seats[s.turn].id);
      if (sec > 0 || sim.current) return;
      if (mySeat === s.turn || (away && host?.id === id) || sec < -5 && host?.id === id) { const n = finish(structuredClone(s), false, seats.length); apply(n); save(n); clearInterval(t); }
    }, 500);
    return () => clearInterval(t);
  }, [s?.v, busy, online.length]);

  useEffect(() => {
    let frame, last = performance.now(), acc = 0;
    const loop = (now) => {
      frame = requestAnimationFrame(loop);
      acc += Math.min(now - last, 100); last = now;
      const g = game.current, cv = canvas.current;
      while (acc >= 1000 / 240) {
        acc -= 1000 / 240;
        const run = sim.current;
        if (!run || run.done) continue;
        const before = run.fallen.length;
        const done = step(run);
        if (run.fallen.length > before) beep(520);
        if (!done) continue;
        run.done = true;
        if (run.mine) { const n = resolve(g.state, run, g.seats.length); apply(n); save(n); }
        else if (next.current) apply(next.current);
        else setTimeout(() => { if (sim.current === run) { sim.current = null; setBusy(false); load(); } }, 5000);
      }
      if (!g || !cv) return;
      const px = Math.round(cv.clientWidth * devicePixelRatio);
      if (cv.width !== px) cv.width = cv.height = px;
      const c = cv.getContext('2d'), st = g.state;
      const side = local ? sideOf(st.turn, 2) : view;
      c.setTransform(px / 1000, 0, 0, px / 1000, 0, 0); c.clearRect(0, 0, 1000, 1000);
      c.translate(500, 500); c.rotate(side * Math.PI / 2); c.translate(-500, -500);
      draw(c, true);
      const disc = (x, y, r, fill, edge) => { c.fillStyle = 'rgba(66,39,31,.35)'; c.beginPath(); c.arc(x + 3, y + 5, r, 0, 7); c.fill(); c.fillStyle = fill; c.strokeStyle = edge; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y, r * 0.55, 0, 7); c.lineWidth = 2; c.stroke(); };
      const look = { w: ['#FFF9E8', '#b9ac95'], b: ['#3b2a29', '#806a66'], q: ['#A73B43', '#FFC45C'] };
      const bodies = sim.current?.bodies;
      if (bodies) bodies.forEach((b) => disc(b.position.x, b.position.y, b.circleRadius, ...(b.coin === 'S' ? ['#FFF0CC', '#236547'] : look[st.coins[b.coin].c])));
      else {
        st.coins.forEach((k) => k.on && disc(k.x, k.y, PHYS.r, ...look[k.c]));
        if (st.winner !== null) return;
        const p = strikerPos(sideOf(st.turn, g.seats.length), aim.current.u);
        disc(p.x, p.y, PHYS.sr, '#FFF0CC', blocked(st, p) ? '#d00' : '#236547');
        if (aim.current.a !== null && prefs.guide) { c.setLineDash([12, 12]); c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + 220 * Math.cos(aim.current.a), p.y + 220 * Math.sin(aim.current.a)); c.stroke(); c.setLineDash([]); }
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [view, seats.length]);

  const point = (e) => {
    if (!myTurn || !e.buttons) return;
    const r = canvas.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 1000 - 500, y = (e.clientY - r.top) / r.height * 1000 - 500;
    const side = sideOf(s.turn, seats.length), rot = -(local ? side : view) * Math.PI / 2;
    const wx = x * Math.cos(rot) - y * Math.sin(rot), wy = x * Math.sin(rot) + y * Math.cos(rot);
    if (e.type === 'pointerdown') e.currentTarget.dataset.move = y > 270 ? '1' : '';
    if (e.currentTarget.dataset.move) aim.current = { u: Math.max(-250, Math.min(250, x)), a: aim.current.a };
    else { const p = strikerPos(side, aim.current.u); aim.current = { u: aim.current.u, a: Math.atan2(500 + wy - p.y, 500 + wx - p.x) }; }
    if (Date.now() - sent.current > 100) { sent.current = Date.now(); send('aim', aim.current); }
  };
  const shoot = () => {
    if (!myTurn || sim.current || aim.current.a === null) return;
    const from = strikerPos(sideOf(s.turn, seats.length), aim.current.u);
    if (blocked(s, from)) return;
    const shot = { from, angle: aim.current.a, power };
    send('shot', shot); run({ ...shot, mine: true });
  };
  const say = async (text) => {
    if (EMOJIS.includes(text)) {
      if (Date.now() - cooled.current < 1000) return;
      cooled.current = Date.now(); beep(880); float(text, me.name); send('emoji', { e: text, name: me.name });
      return;
    }
    const { error: e } = await supabase.rpc('send_chat', { p_room: roomId.current, p_body: text });
    if (e) return alert('Message not sent. Wait a moment and try again.');
    await load(); send('changed', {});
  };
  const leave = async () => { if (!confirm('Leave this room?')) return; if (!local && roomId.current) { await supabase.rpc('leave_room', { p_room: roomId.current }); send('changed', {}); } go('/'); };

  if (!local && !supabase) return <main className="page"><h2>Online play is not set up</h2><p>Add the two Supabase keys in Vercel, then redeploy. Steps are in the README.</p><button onClick={() => go('/')}>Back</button></main>;
  if (error) return <main className="page"><h2>{error}</h2><button onClick={() => go('/')}>Back</button></main>;
  return (
    <main className="page">
      <div className="row"><button onClick={leave}>‹ Leave</button><Menu /></div>
      {!local && !match && <Invite />}
      {status !== 'SUBSCRIBED' && <p role="status">Connecting…</p>}
      <div className="seats">{Array.from({ length: size }, (_, i) => { const p = seats.find((q, n) => (q.seat ?? n) === i); return (
        <div key={i} className={`team ${i % 2 ? 'green' : ''} ${s?.turn === i ? 'turn' : ''}`}>
          <small>{i % 2 ? 'Team B, black' : 'Team A, white'}</small>
          {p ? <><Avatar id={p.avatar} size={40} /><b>{p.name}{host?.id === p.id ? ' (host)' : ''}</b>
            {!local && <small>{!online.includes(p.id) ? 'Disconnected' : match ? 'Online' : p.ready || host?.id === p.id ? 'Ready' : 'Not ready'}</small>}
            {!local && !match && host?.id === id && p.id !== id && <button onClick={() => act('kick_player', { p_user: p.id })}>Remove</button>}</>
            : !local && !match ? <button onClick={() => act('pick_seat', { p_seat: i })}>Sit here</button> : <span>Empty</span>}
          {s && i < 2 && <b className="score">{s.score[i]}</b>}
        </div>); })}</div>
      {!match ? <>
        <p>{Math.min(people.length, size)} of {size} joined</p>
        {host?.id === id ? <button className="big" disabled={!info || people.length !== size || people.some((p) => p.id !== id && !p.ready)} onClick={start}>Start game</button> : <button className="big green" onClick={() => act('set_ready', { p_ready: !people.find((p) => p.id === id)?.ready })}>{people.find((p) => p.id === id)?.ready ? 'Not ready' : 'I am ready'}</button>}
      </> : <>
        <p role="status">{s.winner !== null ? `Team ${s.winner ? 'B' : 'A'} wins!` : `${seats[s.turn].name}’s turn, ${left}s${s.pending ? '. Cover the queen!' : ''}`}</p>
        {s.winner !== null && <Winner team={s.winner} names={seats.filter((_, i) => i % 2 === s.winner).map((p) => p.name).join(' and ')} score={s.score} />}
        <canvas ref={canvas} className="board" onPointerDown={point} onPointerMove={point} />
        {s.winner === null ? <>
          <small>Drag near your baseline to move. Drag on the board to aim.</small>
          <label className="power">Power {power}%<input type="range" min="10" max="100" value={power} onChange={(e) => setPower(+e.target.value)} /></label>
          <button className="big" disabled={!myTurn} onClick={shoot}>Shoot</button>
        </> : (local || host?.id === id) ? <button className="big" onClick={start}>Play again</button> : <p>The host can start a rematch.</p>}
      </>}
      {floats.map((f) => <div key={f.k} className="float" style={{ left: `${f.x}%` }}>{f.e}<small>{f.name}</small></div>)}
      {!local && <ChatDock log={log} onSend={say} />}
    </main>
  );
}
