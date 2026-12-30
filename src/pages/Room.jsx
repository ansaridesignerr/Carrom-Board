import { useEffect, useRef, useState } from 'react';
import { draw, drawCoin, drawStriker } from '../components/Board.jsx';
import Avatar from '../components/Avatar.jsx';
import ChatDock from '../components/ChatDock.jsx';
import { codeOf } from '../roomCode.js';
import './create.css';
import { useSocial } from '../social/Social.jsx';
import { supabase, ensureSession } from '../net.js';
import { prefs, beep } from '../sound.js';
import { Menu, Invite, Winner } from '../components/Extras.jsx';
import { EMOJIS } from '../config/brand.js';
import { useFlights } from '../components/Collected.jsx';
import Players from '../components/Arena.jsx';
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
  const deadline = useRef(0), ring = useRef(null), slider = useRef(null);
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
    // One slot per seat, so an empty 2v2 seat stays empty.
    const slots = Array.from({ length: r.data.mode === '2v2' ? 4 : 2 }, (_, i) => seats.find((q) => q.seat === i) || null);
    const nextMatch = { seats: slots, timer: r.data.timer, state: st };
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
      try { session = await ensureSession(); } catch (e) { return setError(/anonymous/i.test(e.message) ? 'Guest sign-in failed. Enable Anonymous sign-ins in Supabase.' : 'Guest sign-in did not complete. Please try again.'); }
      const uid = session.user.id;
      const res = await supabase.rpc('enter_room', { p_token: token, p_create: !!create, p_mode: room.mode, p_timer: room.timer, p_name: me.name, p_avatar: me.avatar });
      if (res.error) return setError(ERRORS[res.error.message] || res.error.code === 'PGRST202' ? 'Could not open the room. Check the database setup.' : 'Could not open the room. Please try again.');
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
  const seats = match?.seats || people;
  const s = match?.state;
  const mySeat = local ? s?.turn ?? 0 : seats.findIndex((p) => p?.id === id);
  const view = local || mySeat < 0 ? 0 : sideOf(mySeat, seats.length);
  const myTurn = s && s.winner === null && !busy && mySeat === s.turn;
  useFlights(s, canvas, s && local ? sideOf(s.turn, 2) : view);
  const firstState = () => { const order = people.map((p) => p.seat).sort(); return { ...newState(), order, turn: order[0] }; };
  const canStart = size === 4 ? people.length >= 3 : people.length === 2;
  const start = async () => {
    if (local) { const m = { seats: people, timer: room.timer, state: newState() }; m.state.v = (game.current?.state.v || 0) + 1; return begin(m); }
    const { error: e } = await supabase.rpc('start_match', { p_room: roomId.current, p_state: firstState() });
    if (!e) { await load(); send('changed', {}); }
  };
  useEffect(() => { if (local) start(); }, []);
  const lobbyId = info && !info.state ? roomId.current : null;
  useEffect(() => { social.lobby(lobbyId); return () => social.lobby(null); }, [lobbyId]);
  // Friends are ready as soon as they join (also again after a seat change).
  const needsReady = !!lobbyId && info.host !== id && people.some((p) => p.id === id && !p.ready);
  useEffect(() => {
    if (needsReady) supabase.rpc('set_ready', { p_room: lobbyId, p_ready: true }).then(async () => { await load(); send('changed', {}); });
  }, [needsReady]);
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
    deadline.current = end;
    const t = setInterval(() => {
      const sec = Math.ceil((end - Date.now()) / 1000);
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
      // Turn timer: the green ring around the active player's avatar empties.
      if (ring.current && !sim.current) ring.current.style.strokeDashoffset = 100 - Math.max(0, Math.min(1, (deadline.current - Date.now()) / (g.timer * 1000))) * 100;
      if (slider.current) slider.current.value = aim.current.u;
      const px = Math.round(cv.clientWidth * devicePixelRatio);
      if (cv.width !== px) cv.width = cv.height = px;
      const c = cv.getContext('2d'), st = g.state;
      const side = local ? sideOf(st.turn, 2) : view;
      c.setTransform(px / 1000, 0, 0, px / 1000, 0, 0); c.clearRect(0, 0, 1000, 1000);
      c.translate(500, 500); c.rotate(side * Math.PI / 2); c.translate(-500, -500);
      draw(c, true);
      const bodies = sim.current?.bodies;
      if (bodies) bodies.forEach((b) => (b.coin === 'S' ? drawStriker(c, b.position.x, b.position.y, b.circleRadius) : drawCoin(c, b.position.x, b.position.y, b.circleRadius, st.coins[b.coin].c)));
      else {
        st.coins.forEach((k) => k.on && drawCoin(c, k.x, k.y, PHYS.r, k.c));
        if (st.winner !== null) return;
        const p = strikerPos(sideOf(st.turn, g.seats.length), aim.current.u);
        const { a, p: power } = aim.current;
        if (a !== null) {
          c.save(); c.translate(p.x, p.y); c.rotate(a);
          c.fillStyle = 'rgba(60,50,40,.2)'; c.beginPath(); c.arc(0, 0, 60 + power * 1.8, 0, 7); c.fill();
          const tail = PHYS.sr + 6, tip = tail + 45 + power * 1.7, w = 6 + power * .09, head = 24 + power * .18;
          const dots = (from, to, colour) => { c.fillStyle = colour; for (let d = from; d < to; d += 24) { c.beginPath(); c.arc(d, 0, 5, 0, 7); c.fill(); } };
          if (prefs.guide) dots(tip + 16, tip + 60 + power * 2.6, '#fff');
          dots(-(tail + 20 + power * 1.6), -tail, 'rgba(60,50,45,.6)');
          c.beginPath(); c.moveTo(tail, -w * .5); c.lineTo(tip - head, -w); c.lineTo(tip - head, -w * 2.2); c.lineTo(tip, 0); c.lineTo(tip - head, w * 2.2); c.lineTo(tip - head, w); c.lineTo(tail, w * .5); c.closePath();
          c.fillStyle = `hsl(${55 - power * .55} 95% 52%)`; c.fill(); c.strokeStyle = 'rgba(110,20,0,.8)'; c.lineWidth = 3; c.stroke(); c.restore();
        }
        drawStriker(c, p.x, p.y, PHYS.sr, blocked(st, p));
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
    // The slider moves the striker; dragging from the striker aims and shoots.
    if (Math.hypot(p.x - aim.current.u, p.y - 325) >= 90) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { turn: s.v };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.turn !== s.v) return;
    const p = spot(e), px = p.x - aim.current.u, py = p.y - 325, pull = Math.hypot(px, py);
    const side = sideOf(s.turn, seats.length);
    aim.current = { u: aim.current.u, a: pull < 45 ? null : Math.atan2(-py, -px) - side * Math.PI / 2, p: Math.max(8, Math.min(100, (pull - 45) / 2.2)) };
    share();
  };
  const slide = (e) => { if (!myTurn || sim.current) return; aim.current = { u: clamp(+e.target.value), a: null }; share(); };
  const up = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.turn !== s.v || !myTurn || sim.current) return;
    const { a, p, u } = aim.current;
    if (e.type === 'pointercancel' || a === null) { aim.current = { u, a: null }; return share(true); }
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
  if (error) return <main className="page"><h2>{error}</h2><button onClick={() => location.reload()}>Try again</button><button onClick={() => go('/')}>Back</button></main>;
  if (match) return (
    <main className="play">
      <header><button onClick={leave} aria-label="Leave room">‹</button><Menu label="⚙" /></header>
      <Players seats={seats} s={s} online={online} local={local} ring={ring} />
      <div className="stage">{s.combo?.n > 1 && <div key={s.combo.n} className="combo" role="status">{seats[s.combo.seat]?.name} <b>{s.combo.n}x</b> COMBO! 🔥</div>}<canvas ref={canvas} className="board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></div>
      <input ref={slider} className="slider" type="range" min="-250" max="250" defaultValue="0" aria-label="Move striker" disabled={!myTurn} onInput={slide} onPointerUp={() => share(true)} />
      <p className="hint" role="status">{s.winner !== null ? 'Match over' : status !== 'SUBSCRIBED' ? 'Connecting…' : s.pending ? 'Cover the queen' : myTurn ? 'Slide to move, pull the striker to shoot.' : `${seats[s.turn].name}’s turn`}</p>
      {s.winner !== null && <div className="modal"><div>
        <Winner team={s.winner} names={seats.filter((p, i) => p && i % 2 === s.winner).map((p) => p.name).join(' and ')} score={s.score} />
        {!local && seats.filter((p) => p && p.id !== id && social.canAdd(p.id)).map((p) => <button key={p.id} onClick={() => social.add(p.id)}>➕ Add {p.name}</button>)}
        {local || host?.id === id ? <button onClick={start}>Play again</button> : <p>The host can start a rematch.</p>}
        <button onClick={leave}>Leave</button>
      </div></div>}
      {floats.map((f) => <div key={f.k} className="float" style={{ left: `${f.x}%` }}>{f.e}<small>{f.name}</small></div>)}
      {!local && <ChatDock log={log} onSend={say} />}
    </main>
  );
  return (
    <main className="page cr lobby">
      <header><div className="cr-help"><Menu label="?" /></div><h2>Lobby</h2><button className="cr-x" aria-label="Leave room" onClick={leave}>✕</button></header>
      {!local && !match && <>
        {codeOf(token) && <div className="code-box"><small>Room code, share it with your friend</small><strong>{codeOf(token)}</strong></div>}
        <div className="row"><button onClick={social.show}>👥 Invite a friend</button><Invite /></div>
      </>}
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
        <p>{Math.min(people.length, size)} of {size} joined{size === 4 && people.length === 3 ? '. You can start now, or wait for one more.' : ''}</p>
        {host?.id === id ? <button className="big" disabled={!info || !canStart || people.some((p) => p.id !== id && !p.ready)} onClick={start}>{size === 4 && people.length === 3 ? 'Start 2 vs 1' : 'Start game'}</button> : <p>You are ready. Waiting for the host to start.</p>}
      </>
      {floats.map((f) => <div key={f.k} className="float" style={{ left: `${f.x}%` }}>{f.e}<small>{f.name}</small></div>)}
      {!local && <ChatDock log={log} onSend={say} />}
    </main>
  );
}
