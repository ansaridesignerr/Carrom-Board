import { useEffect, useRef } from 'react';
const TAU = Math.PI * 2;

const circle = (c, x, y, r, fill, edge, w = 3) => { c.beginPath(); c.arc(x, y, r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.strokeStyle = edge; c.lineWidth = w; c.stroke(); } };
const shine = (c, x, y, r, light, dark) => { const g = c.createRadialGradient(x - r * .4, y - r * .5, 1, x, y, r); g.addColorStop(0, light); g.addColorStop(1, dark); return g; };
const COIN = { w: ['#ffffff', '#fbf3e2', '#6e4b25'], b: ['#6a6a70', '#141416', '#000000'], q: ['#ff8a8a', '#d0121f', '#7c000a'] };

// Flat turned-wood discs: [face centre, face edge, side, groove]. Each is painted once, then copied.
const WOOD = { w: ['#ffffff', '#f7f4ea', '#4a3018', 'rgba(120,105,80,.55)'], b: ['#3a332f', '#1f1a18', '#070505', 'rgba(190,170,150,.34)'], q: ['#c92a28', '#a3141a', '#610a0c', 'rgba(255,190,160,.42)'] };
const sprites = {};
function sprite(type) {
  if (sprites[type]) return sprites[type];
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), [mid, rim, side, groove] = WOOD[type];
  circle(c, 64, 64, 63, side);
  const face = c.createRadialGradient(50, 46, 4, 64, 64, 60); face.addColorStop(0, mid); face.addColorStop(1, rim);
  circle(c, 64, 63, 58, face);
  c.save(); circle(c, 64, 63, 58); c.clip(); grain(c, 4, 4, 120, 120, 34, type === 'w' ? 'rgba(150,130,95,A)' : 'rgba(0,0,0,A)', 10); c.restore();
  [45, 39, 17].forEach((r) => { circle(c, 64, 63, r, null, groove, 2.5); circle(c, 64, 65, r, null, 'rgba(255,255,255,.14)', 1.2); });
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.32)'; c.beginPath(); c.arc(64, 63, 56, Math.PI, Math.PI * 1.6); c.stroke();
  return (sprites[type] = cv);
}

export function drawCoin(c, x, y, r, type) {
  circle(c, x + 1.5, y + 2.5, r, 'rgba(40,18,4,.36)');
  c.drawImage(sprite(type), x - r, y - r, r * 2, r * 2);
}

export function drawStriker(c, x, y, r, bad) {
  circle(c, x + 3, y + 7, r, 'rgba(50,25,10,.4)');
  circle(c, x, y, r, shine(c, x, y, r, '#fff3a8', '#c98a12'), bad ? '#d00' : '#8a5a06', 3);
  circle(c, x, y, r * .8, shine(c, x, y, r, '#8df06a', '#1f8a24'), '#fff6b0', 2);
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; c.beginPath(); c.ellipse(x + Math.cos(a) * r * .38, y + Math.sin(a) * r * .38, r * .27, r * .11, a, 0, TAU); c.fillStyle = '#f4ffe8'; c.fill(); }
  circle(c, x, y, r * .14, '#2c9a2c');
}

// Fine wood grain along x, clipped to the current path. Seeded, so it looks the same every time.
function grain(c, x, y, w, h, count, colour, wave) {
  let n = 7;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const yy = y + rnd() * h, k = (rnd() - .5) * wave;
    c.strokeStyle = colour.replace('A', (.03 + rnd() * .09).toFixed(2)); c.lineWidth = .5 + rnd() * 1.5;
    c.beginPath(); c.moveTo(x, yy); c.bezierCurveTo(x + w * .3, yy + k, x + w * .7, yy - k, x + w, yy + (rnd() - .5) * wave); c.stroke();
  }
}
const fade = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };

function paint(c) {
  const rect = (x, y, w, h, r, fill) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
  c.beginPath(); c.roundRect(4, 4, 992, 992, 62); c.clip(); // nothing pokes out past the rounded corners
  rect(0, 0, 1000, 1000, 0, '#2a1006');
  // playing surface: varnished light plywood
  rect(44, 44, 912, 912, 6, '#bd8a58');
  c.save(); c.clip(); grain(c, 44, 44, 912, 912, 110, 'rgba(100,58,22,A)', 14);
  const light = c.createRadialGradient(410, 360, 40, 500, 500, 680); light.addColorStop(0, 'rgba(255,226,180,.14)'); light.addColorStop(.6, 'rgba(255,220,170,0)'); light.addColorStop(1, 'rgba(110,62,20,.16)');
  c.fillStyle = light; c.fillRect(44, 44, 912, 912); c.restore();
  // four mitred rosewood rails
  for (let i = 0; i < 4; i++) {
    c.save(); c.translate(500, 500); c.rotate(i * Math.PI / 2); c.translate(-500, -500);
    c.beginPath(); c.moveTo(6, 6); c.lineTo(994, 6); c.lineTo(948, 52); c.lineTo(52, 52); c.closePath();
    c.fillStyle = fade(c, 0, 6, 0, 52, '#7a3a1a', '#9c5428', '#86431d', '#5c2a10'); c.fill(); c.clip();
    grain(c, 0, 6, 1000, 46, 18, 'rgba(35,10,0,A)', 9);
    c.fillStyle = 'rgba(255,205,150,.2)'; c.fillRect(0, 15, 1000, 3); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 48, 1000, 4);
    c.restore();
    c.save(); c.translate(500, 500); c.rotate(i * Math.PI / 2); c.fillStyle = fade(c, 0, -448, 0, -430, 'rgba(60,25,5,.4)', 'rgba(60,25,5,0)'); c.fillRect(-448, -448, 896, 18); c.restore();
  }
  // brass corner caps with screws
  for (let i = 0; i < 4; i++) {
    c.save(); c.translate(500, 500); c.rotate(i * Math.PI / 2); c.translate(-500, -500);
    c.beginPath(); c.moveTo(4, 66); c.quadraticCurveTo(4, 4, 66, 4); c.lineTo(150, 4); c.lineTo(146, 46); c.quadraticCurveTo(52, 52, 46, 146); c.lineTo(4, 150); c.closePath();
    c.fillStyle = fade(c, 0, 0, 120, 120, '#f6d67a', '#d9a53a', '#b57f22', '#e3b64c'); c.fill(); c.strokeStyle = '#6d4305'; c.lineWidth = 3; c.stroke();
    c.restore();
  }
  // pockets with depth and net
  [[105, 105], [895, 105], [105, 895], [895, 895]].forEach(([x, y]) => {
    circle(c, x, y, 52, fade(c, x - 40, y - 40, x + 40, y + 40, '#4a2109', '#d9a45a'));
    c.save(); circle(c, x, y, 45); c.clip(); const hole = c.createRadialGradient(x, y + 10, 4, x, y, 46); hole.addColorStop(0, '#2b160a'); hole.addColorStop(1, '#030100'); c.fillStyle = hole; c.fillRect(x - 46, y - 46, 92, 92);
    c.strokeStyle = 'rgba(215,185,140,.08)'; c.lineWidth = 2;
    for (let d = -80; d <= 80; d += 16) { c.beginPath(); c.moveTo(x + d - 46, y - 46); c.lineTo(x + d + 46, y + 46); c.moveTo(x + d + 46, y - 46); c.lineTo(x + d - 46, y + 46); c.stroke(); }
    c.restore();
  });
  // printed markings
  const ink = '#3a1a0c', red = '#9c241a';
  const dot = (x, y, r) => { circle(c, x, y, r, red, ink, 2.5); circle(c, x, y, r * .55, null, '#f0c9a0', 1.5); };
  const line = (w, ...p) => { c.lineWidth = w; c.strokeStyle = ink; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.stroke(); };
  for (let i = 0; i < 4; i++) {
    c.save(); c.translate(500, 500); c.rotate(i * Math.PI / 2);
    line(5, -260, 352, 260, 352); line(2, -260, 298, 260, 298); [-260, 260].forEach((x) => dot(x, 325, 27));
    c.rotate(Math.PI / 4); line(2.5, 0, 240, 0, 470);
    c.fillStyle = ink; c.beginPath(); c.moveTo(-11, 448); c.lineTo(0, 476); c.lineTo(11, 448); c.lineTo(0, 456); c.fill();
    c.strokeStyle = ink; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 270, 42, -.25 * Math.PI, 1.25 * Math.PI); c.stroke(); c.restore();
  }
  circle(c, 500, 500, 150, null, ink, 3); circle(c, 500, 500, 140, null, red, 2); circle(c, 500, 500, 34, null, ink, 2);
  for (let i = 0; i < 16; i++) {
    c.save(); c.translate(500, 500); c.rotate(i * TAU / 16); const len = i % 2 ? 86 : 136;
    [[-13, red], [13, ink]].forEach(([w, fill]) => { c.fillStyle = fill; c.globalAlpha = .5; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, -len * .3); c.lineTo(0, -len); c.fill(); });
    c.restore();
  }
  // varnish reflection
  rect(52, 52, 896, 896, 4, fade(c, 80, 0, 920, 1000, 'rgba(255,255,255,0)', 'rgba(255,255,255,.04)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)'));
}

// The board is painted once per size and then copied, so the detail costs nothing per frame.
let cache;
export function draw(c, bare) {
  const px = Math.min(1600, c.canvas.width || 1000);
  if (cache?.width !== px) { cache = document.createElement('canvas'); cache.width = cache.height = px; const o = cache.getContext('2d'); o.scale(px / 1000, px / 1000); paint(o); }
  c.drawImage(cache, 0, 0, 1000, 1000);
  if (!bare) drawCoin(c, 500, 500, 25, 'q');
}

export default function Board() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const render = () => {
      const px = Math.round(cv.clientWidth * devicePixelRatio);
      cv.width = cv.height = px;
      const c = cv.getContext('2d'); c.scale(px / 1000, px / 1000); draw(c);
    };
    const ro = new ResizeObserver(render); ro.observe(cv);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={ref} className="board" aria-label="Carrom board" />;
}
