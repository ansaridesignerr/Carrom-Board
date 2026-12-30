import Matter from 'matter-js';
const { Engine, Bodies, Body, Composite } = Matter;
export const PHYS = { r: 25, sr: 32, pocket: 43, strikerPocket: 37, friction: 0.022, brake: 0.12, bounce: 0.82, maxSpeed: 50, bonus: 3 };
const POCKETS = [[105,105],[895,105],[105,895],[895,895]];
export const sideOf = (seat, n) => (n === 2 ? seat * 2 : seat);
export const strikerPos = (side, u) => { const a = -side * Math.PI / 2; return { x: 500 + u * Math.cos(a) - 325 * Math.sin(a), y: 500 + u * Math.sin(a) + 325 * Math.cos(a) }; };
export const blocked = (s, p) => s.coins.some((c) => c.on && Math.hypot(c.x - p.x, c.y - p.y) < PHYS.r + PHYS.sr);

export function newState() {
  const coins = [{ c: 'q', x: 500, y: 500 }];
  [[6, 52], [12, 102]].forEach(([n, d]) => { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; coins.push({ c: i % 2 ? 'b' : 'w', x: 500 + d * Math.cos(a), y: 500 + d * Math.sin(a) }); } });
  return { v: 0, turn: 0, queen: null, pending: false, winner: null, score: [0, 0], by: {}, coins: coins.map((c, id) => ({ ...c, id, on: true })) };
}

export function startShot(state, from, angle, power) {
  const engine = Engine.create({ gravity: { x: 0, y: 0 } });
  const opt = { restitution: PHYS.bounce, friction: 0, frictionAir: PHYS.friction };
  const walls = [[500,12,1100,100],[500,988,1100,100],[12,500,100,1100],[988,500,100,1100]].map((w) => Bodies.rectangle(...w, { isStatic: true, restitution: PHYS.bounce }));
  const coins = state.coins.filter((c) => c.on).map((c) => Object.assign(Bodies.circle(c.x, c.y, PHYS.r, opt), { coin: c.id }));
  const striker = Object.assign(Bodies.circle(from.x, from.y, PHYS.sr, { ...opt, density: 0.0016 }), { coin: 'S' });
  Composite.add(engine.world, [...walls, ...coins, striker]);
  const speed = PHYS.maxSpeed * (power / 100) ** 1.15;
  Body.setVelocity(striker, { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed });
  return { engine, bodies: [...coins, striker], fallen: [], steps: 0 };
}

export function step(sim) {
  Engine.update(sim.engine, 1000 / 240); sim.steps++;
  // Constant braking like a real board, so pieces do not keep creeping.
  sim.bodies.forEach((b) => {
    const v = Body.getVelocity(b), speed = Math.hypot(v.x, v.y);
    if (!speed) return;
    const k = Math.max(0, speed - PHYS.brake / 4) / speed;
    Body.setVelocity(b, { x: v.x * k, y: v.y * k });
  });
  sim.bodies = sim.bodies.filter((b) => {
    const reach = b.coin === 'S' ? PHYS.strikerPocket : PHYS.pocket; // striker must be more than half inside
    if (!POCKETS.some(([x, y]) => Math.hypot(b.position.x - x, b.position.y - y) < reach)) return true;
    sim.fallen.push(b.coin); (sim.at ||= {})[b.coin] = POCKETS.findIndex(([x, y]) => Math.hypot(b.position.x - x, b.position.y - y) < PHYS.pocket); Composite.remove(sim.engine.world, b); return false;
  });
  return sim.steps > 2880 || (sim.steps > 10 && sim.bodies.every((b) => b.speed < 0.12));
}

function putBack(s, coin) {
  if (!coin) return;
  for (let i = 0; i < 300; i++) {
    const p = { x: 500 + i * 0.8 * Math.cos(i), y: 500 + i * 0.8 * Math.sin(i) };
    if (i === 299 || !s.coins.some((c) => c.on && Math.hypot(c.x - p.x, c.y - p.y) < PHYS.r * 2)) return Object.assign(coin, p, { on: true });
  }
}

export function resolve(state, sim, players) {
  const s = structuredClone(state);
  sim.bodies.forEach((b) => { if (b.coin !== 'S') Object.assign(s.coins[b.coin], { x: b.position.x, y: b.position.y }); });
  sim.fallen.forEach((id) => { if (id !== 'S') s.coins[id].on = false; });
  const team = s.turn % 2, color = team ? 'b' : 'w';
  const own = sim.fallen.filter((id) => s.coins[id]?.c === color);
  const foul = sim.fallen.includes('S'), queenNow = sim.fallen.includes(0);
  let again = own.length > 0 && !foul;
  // Display only: who pocketed each coin ([seat, pocket]). An opponent's coin goes to that team's first seat.
  s.by = { ...s.by };
  sim.fallen.forEach((id) => { if (id !== 'S') s.by[id] = [id === 0 || s.coins[id].c === color ? s.turn : team ? 0 : 1, sim.at?.[id] ?? null]; });
  if (foul) {
    own.forEach((id) => putBack(s, s.coins[id]));
    putBack(s, s.coins.find((c) => !c.on && c.c === color));
    if (queenNow || s.pending) putBack(s, s.coins[0]);
    s.pending = false;
  } else if (queenNow || s.pending) {
    if (own.length) { s.queen = team; s.pending = false; }
    else if (queenNow) { s.pending = true; again = true; }
    else { putBack(s, s.coins[0]); s.pending = false; }
  }
  // Combo: own-colour coins pocketed in one unbroken turn. finish() clears it when the turn passes.
  if (own.length && !foul) s.combo = { seat: s.turn, n: (s.combo?.seat === s.turn ? s.combo.n : 0) + own.length };
  [0, 1].forEach((t) => {
    const c = t ? 'b' : 'w';
    if (s.coins.some((x) => x.on && x.c === c)) return;
    if (s.queen === null) { putBack(s, s.coins.find((x) => !x.on && x.c === c)); again = false; }
    else if (s.winner === null) s.winner = t;
  });
  return finish(s, again, players);
}

export function finish(s, again, players) {
  if (!again) { s.combo = null; if (s.pending) { putBack(s, s.coins[0]); s.pending = false; } s.turn = s.order ? s.order[(s.order.indexOf(s.turn) + 1) % s.order.length] : (s.turn + 1) % players; }
  s.score = [0, 1].map((t) => s.coins.filter((c) => !c.on && c.c === (t ? 'b' : 'w')).length + (s.queen === t ? PHYS.bonus : 0));
  s.v++; return s;
}
