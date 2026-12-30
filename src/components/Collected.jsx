import { useLayoutEffect, useRef } from 'react';
import { prefs } from '../sound.js';
import arena from '../assets/game/arena.webp';
import './collected.css';

const POCKETS = [[105, 105], [895, 105], [105, 895], [895, 895]];
export const arenaStyle = { '--arena': `url(${arena})` };

// Everything shown here is derived from the synced match state.
function collected(s) {
  return s.coins.filter((c) => !c.on).map((c) => {
    const queen = c.c === 'q';
    const [seat, pocket] = s.by?.[c.id] || [queen ? s.queen ?? s.turn : c.c === 'w' ? 0 : 1, null];
    return { id: c.id, c: c.c, seat, pocket, pending: queen && s.queen === null };
  });
}

export function CoinCount({ state, seat }) {
  const mine = collected(state).filter((k) => k.seat === seat);
  const n = mine.filter((k) => k.c !== 'q').length, q = mine.find((k) => k.c === 'q'), c = seat % 2 ? 'b' : 'w';
  return (<span className="got">
    {q && <i data-coin={q.id} className={`disc q ${q.pending ? 'pending' : 'secured'}`} aria-label={q.pending ? 'Queen, not yet covered' : 'Queen secured'}>♛</i>}
    <span className="one" aria-label={`${n} ${c === 'w' ? 'white' : 'black'} coins collected`}><i data-row={seat} className={`disc ${c}`} /><b key={n}>{n}</b></span>
  </span>);
}

export function useFlights(state, canvas, side) {
  const prev = useRef(state);
  useLayoutEffect(() => {
    const old = prev.current;
    prev.current = state;
    // Only one step forward is animated: no replay after reconnect, refresh or rematch.
    if (!state || !old || state.v !== old.v + 1 || !canvas.current || document.hidden || prefs.calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = canvas.current.getBoundingClientRect();
    const onScreen = (x, y) => {
      const a = side * Math.PI / 2, dx = x - 500, dy = y - 500;
      return [box.left + (500 + dx * Math.cos(a) - dy * Math.sin(a)) * box.width / 1000, box.top + (500 + dx * Math.sin(a) + dy * Math.cos(a)) * box.height / 1000];
    };
    const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const fly = (type, from, to, done) => {
      const el = document.createElement('i');
      el.className = `disc flight ${type}`; el.textContent = type === 'q' ? '♛' : '';
      document.body.append(el);
      const at = ([x, y], k) => `translate(${x - 7}px,${y - 7}px) scale(${k})`;
      el.animate([{ transform: at(from, 1.6) }, { transform: at(to, 1) }], { duration: 550, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' })
        .finished.finally(() => { el.remove(); done?.(); });
    };
    const before = new Map(collected(old).map((k) => [k.id, k]));
    const after = collected(state);
    after.forEach((k) => {
      const el = document.querySelector(k.c === 'q' ? `[data-coin="${k.id}"]` : `[data-row="${k.seat % 2}"]`);
      if (!el) return;
      const was = before.get(k.id);
      if (was) { if (was.pending && !k.pending) el.classList.add('gold'); return; }
      if (k.pocket === null) return;
      if (k.c === 'q') el.style.visibility = 'hidden';
      fly(k.c, onScreen(...POCKETS[k.pocket]), centre(el), () => { el.style.visibility = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add(k.c === 'q' && !k.pending ? 'gold' : 'pop'); });
    });
    before.forEach((k) => {
      const coin = state.coins[k.id], row = document.querySelector(`[data-row="${k.seat % 2}"]`);
      if (coin.on && row) fly(k.c, centre(row), onScreen(coin.x, coin.y));
    });
  }, [state?.v]);
}
