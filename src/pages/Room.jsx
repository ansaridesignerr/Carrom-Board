import { useEffect, useRef, useState } from 'react';
import { draw } from '../components/Board.jsx';
import Avatar from '../components/Avatar.jsx';
import ChatDock from '../components/ChatDock.jsx';
import { useSocial } from '../social/Social.jsx';
import { supabase, ensureSession } from '../net.js';
import { prefs, beep } from '../sound.js';
import { Menu, Invite, Winner } from '../components/Extras.jsx';
import { EMOJIS } from '../config/brand.js';
import { CoinCount, useFlights, arenaStyle } from '../components/Collected.jsx';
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
  const drag = useRef(null);
  const social = useSocial();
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
      let session;
      try { session = await ensureSession(); } catch { return setError('Guest sign-in failed. Enable Anonymous sign-ins in Supabase.'); }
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
  useFlights(s, canvas, s && local ? sideOf(s.turn, 2) : view);
  const start = async () => {
    if (local) { const m = { seats: people, timer: room.timer, state: newState() }; m.state.v = (game.current?.state.v || 0) + 1; return begin(m); }
    const { error: e } = await supabase.rpc('start_match', { p_room: roomId.current, p_state: newState() });
    if (!e) { await load(); send('changed', {}); }
  };
  useEffect(() => { if (local) start(); }, []);
  const lobbyId = info && !info.state ? roomId.current : null;
  useEffect(() => { social.lobby(lobbyId); return () => social.lobby(null); }, [lobbyId]);
  // Android back button: ask before leaving the room.
  const leaveRef = useRef(null);
  useEffect(() => {
    if (!history.state?.guard) history.pushState({ guard: true }, '', location.href);
    const back = () => { history.pushState({ guard: true }, '', location.href); leaveRef.current?.(); };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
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
      const look = { w: ['#FFF9E8', '#b9ac95'], b: ['#3b2a29', '#806a66'], q: ['#F0102F', '#FFE066'] };
      const pulse = prefs.calm ? 0.5 : (Math.sin(performance.now() / 220) + 1) / 2;
      const crown = (x, y) => {
        c.save(); c.translate(x, y); c.rotate(-side * Math.PI / 2);
        c.strokeStyle = '#FFE066'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, PHYS.r + 5 + pulse * 5, 0, 7); c.stroke();
        c.beginPath(); [[-18, 11], [-21, -14], [-9, -3], [0, -19], [9, -3], [21, -14], [18, 11]].forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath();
        c.fillStyle = '#FFD21F'; c.fill(); c.strokeStyle = '#6b2a00'; c.lineWidth = 3; c.stroke(); c.restore();
      };
      const bodies = sim.current?.bodies;
      if (bodies) bodies.forEach((b) => disc(b.position.x, b.position.y, b.circleRadius, ...(b.coin === 'S' ? ['#FFF0CC', '#236547'] : look[st.coins[b.coin].c])));
      if (bodies) bodies.forEach((b) => b.coin === 0 && crown(b.position.x, b.position.y));
      else {
        st.coins.forEach((k) => k.on && disc(k.x, k.y, PHYS.r, ...look[k.c]));
        if (st.coins[0].on) crown(st.coins[0].x, st.coins[0].y);
        if (st.winner !== null) return;
        const p = strikerPos(sideOf(st.turn, g.seats.length), aim.current.u);
        // Pulsing glow and arrow mark the striker of the player whose turn it is.
        c.save(); c.shadowColor = '#fff'; c.shadowBlur = 25;
        c.strokeStyle = '#00E5FF'; c.lineWidth = 9; c.beginPath(); c.arc(p.x, p.y, PHYS.sr + 12 + pulse * 14, 0, 7); c.stroke(); c.restore();
        disc(p.x, p.y, PHYS.sr, '#FFF0CC', blocked(st, p) ? '#d00' : '#236547');
        if (aim.current.a === null) {
          c.save(); c.translate(p.x, p.y); c.rotate(-sideOf(st.turn, g.seats.length) * Math.PI / 2);
          c.translate(0, -62 - pulse * 14); c.beginPath(); c.moveTo(-22, -26); c.lineTo(22, -26); c.lineTo(0, 4); c.closePath();
          c.fillStyle = '#00E5FF'; c.fill(); c.strokeStyle = '#073b46'; c.lineWidth = 4; c.stroke(); c.restore();
        }
        if (aim.current.a !== null && prefs.guide) { c.setLineDash([12, 12]); c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + (80 + aim.current.p * 3.2) * Math.cos(aim.current.a), p.y + (80 + aim.current.p * 3.2) * Math.sin(aim.current.a)); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(p.x, p.y, PHYS.sr + 8 + aim.current.p / 2, 0, 7); c.strokeStyle = `hsl(${120 - aim.current.p * 1.2} 90% 45%)`; c.lineWidth = 7; c.stroke(); }
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [view, seats.length]);

  // Screen frame: the active player's striker is always at (u, 325) from the board centre.
  const spot = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 1000 - 500, y: (e.clientY - r.top) / r.height * 1000 - 500 }; };
  const clamp = (x) => Math.max(-250, Math.min(250, x));
  const share = (force) => { if (force || Date.now() - sent.current > 80) { sent.current = Date.now(); send('aim', aim.current); } };
  const down = (e) => {
    if (!myTurn || sim.current) return;
    const p = spot(e);
    const onStriker = Math.hypot(p.x - aim.current.u, p.y - 325) < 90;
    if (!onStriker && Math.abs(p.y - 325) > 60) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!onStriker) aim.current = { u: clamp(p.x), a: null };
    drag.current = { from: p, mode: onStriker ? null : 'move', turn: s.v };
    share(true);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.turn !== s.v) return;
    const p = spot(e), dx = p.x - d.from.x, dy = p.y - d.from.y;
    if (!d.mode) {
      if (Math.hypot(dx, dy) < 25) return;
      d.mode = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'move' : 'aim';
    }
    if (d.mode === 'move') aim.current = { u: clamp(p.x), a: null };
    else {
      const px = p.x - aim.current.u, py = p.y - 325, pull = Math.hypot(px, py);
      const side = sideOf(s.turn, seats.length);
      aim.current = { u: aim.current.u, a: pull < 45 ? null : Math.atan2(-py, -px) - side * Math.PI / 2, p: Math.max(8, Math.min(100, (pull - 45) / 2.2)) };
    }
    share();
  };
  const up = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.turn !== s.v || !myTurn || sim.current) return;
    const { a, p, u } = aim.current;
    if (e.type === 'pointercancel' || d.mode !== 'aim' || a === null) { aim.current = { u, a: null }; return share(true); }
    const from = strikerPos(sideOf(s.turn, seats.length), u);
    if (blocked(s, from)) { aim.current = { u, a: null }; return share(true); }
    const shot = { from, angle: a, power: p };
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
  leaveRef.current = leave;

  if (!local && !supabase) return <main className="page"><h2>Online play is not set up</h2><p>Add the two Supabase keys in Vercel, then redeploy. Steps are in the README.</p><button onClick={() => go('/')}>Back</button></main>;
  if (error) return <main className="page"><h2>{error}</h2><button onClick={() => go('/')}>Back</button></main>;
  if (match) return (
    <main className="play" style={arenaStyle}>
      <header><button onClick={leave} aria-label="Leave room">‹</button><span role="status" className={myTurn ? 'mine' : ''}>{s.winner !== null ? 'Match over' : status !== 'SUBSCRIBED' ? 'Connecting…' : `${myTurn && !local ? 'Your turn!' : `${seats[s.turn].name}’s turn`} ${left}s${s.pending ? '. Cover the queen' : ''}`}</span><Menu label="⚙" /></header>
      <div className="players">{seats.map((p, i) => (
        <div key={i} className={`chip ${i % 2 ? 'green' : ''} ${s.turn === i ? 'turn' : ''}`}>
          <Avatar id={p.avatar} size={30} />
          <span>{p.name}<small><i className={`dot ${i % 2 ? 'b' : 'w'}`} />{!local && !online.includes(p.id) ? 'Disconnected' : i % 2 ? 'Black' : 'White'}{s.turn === i ? ' • Playing' : ''}</small></span>
          <CoinCount state={s} seat={i} />
          <b className="score">{s.score[i % 2]}</b>
        </div>))}</div>
      <div className="stage"><canvas ref={canvas} className="board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></div>
      <p className="hint">{myTurn ? 'Slide the striker to move. Pull back and release to shoot.' : 'Wait for your turn.'}</p>
      {s.winner !== null && <div className="modal"><div>
        <Winner team={s.winner} names={seats.filter((_, i) => i % 2 === s.winner).map((p) => p.name).join(' and ')} score={s.score} />
        {!local && seats.filter((p) => p.id !== id && social.canAdd(p.id)).map((p) => <button key={p.id} onClick={() => social.add(p.id)}>➕ Add {p.name}</button>)}
        {local || host?.id === id ? <button onClick={start}>Play again</button> : <p>The host can start a rematch.</p>}
        <button onClick={leave}>Leave</button>
      </div></div>}
      {floats.map((f) => <div key={f.k} className="float" style={{ left: `${f.x}%` }}>{f.e}<small>{f.name}</small></div>)}
      {!local && <ChatDock log={log} onSend={say} />}
    </main>
  );
  return (
    <main className="page">
      <div className="row"><button onClick={leave}>‹ Leave</button><Menu /></div>
      {!local && !match && <><button onClick={social.show}>👥 Invite a friend</button><Invite /></>}
      {status !== 'SUBSCRIBED' && <p role="status">Connecting…</p>}
      <div className="seats">{Array.from({ length: size }, (_, i) => { const p = seats.find((q, n) => (q.seat ?? n) === i); return (
        <div key={i} className={`team ${i % 2 ? 'green' : ''} ${s?.turn === i ? 'turn' : ''}`}>
          <small><i className={`dot ${i % 2 ? 'b' : 'w'}`} />{i % 2 ? 'Team B, black' : 'Team A, white'}</small>
          {p ? <><Avatar id={p.avatar} size={40} /><b>{p.name}{host?.id === p.id ? ' (host)' : ''}</b>
            {!local && <small>{!online.includes(p.id) ? 'Disconnected' : match ? 'Online' : p.ready || host?.id === p.id ? 'Ready' : 'Not ready'}</small>}
            {!local && p.id !== id && social.canAdd(p.id) && <button onClick={() => social.add(p.id)}>➕ Add friend</button>}
            {!local && !match && host?.id === id && p.id !== id && <button onClick={() => act('kick_player', { p_user: p.id })}>Remove</button>}</>
            : !local && !match ? <button onClick={() => act('pick_seat', { p_seat: i })}>Sit here</button> : <span>Empty</span>}
          {s && i < 2 && <b className="score">{s.score[i]}</b>}
        </div>); })}</div>
      <>
        <p>{Math.min(people.length, size)} of {size} joined</p>
        {host?.id === id ? <button className="big" disabled={!info || people.length !== size || people.some((p) => p.id !== id && !p.ready)} onClick={start}>Start game</button> : <button className="big green" onClick={() => act('set_ready', { p_ready: !people.find((p) => p.id === id)?.ready })}>{people.find((p) => p.id === id)?.ready ? 'Not ready' : 'I am ready'}</button>}
      </>
      {floats.map((f) => <div key={f.k} className="float" style={{ left: `${f.x}%` }}>{f.e}<small>{f.name}</small></div>)}
      {!local && <ChatDock log={log} onSend={say} />}
    </main>
  );
}
