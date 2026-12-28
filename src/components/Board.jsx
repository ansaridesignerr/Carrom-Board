import { useEffect, useRef } from 'react';
const TAU = Math.PI * 2;

export function draw(c, bare) {
  const disc = (x, y, r, fill, stroke, w = 3) => {
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
  };
  const box = (x, y, s, r, fill) => { c.beginPath(); c.roundRect(x, y, s, s, r); c.fillStyle = fill; c.fill(); };
  box(0, 0, 1000, 60, '#42271F'); box(8, 8, 984, 54, '#B65A32'); box(48, 48, 904, 22, '#7A351F'); const wood = c.createRadialGradient(420, 380, 50, 500, 500, 640); wood.addColorStop(0, '#FFE3AE'); wood.addColorStop(1, '#E9AE66'); box(58, 58, 884, 14, wood);
  c.strokeStyle = '#FFC45C'; c.lineWidth = 3; c.strokeRect(50, 50, 900, 900);
  c.strokeStyle = 'rgba(157,75,44,.12)'; c.lineWidth = 2;
  for (let y = 70; y < 935; y += 13) { c.beginPath(); c.moveTo(60, y); c.bezierCurveTo(350, y + 10, 650, y - 10, 940, y); c.stroke(); }
  [[105,105],[895,105],[105,895],[895,895]].forEach(([x,y]) => { disc(x, y, 43, '#1d0d09', '#9D4B2C', 8); disc(x, y + 6, 30, '#32180f'); });
  for (let i = 0; i < 4; i++) {
    c.save(); c.translate(500, 500); c.rotate(i * Math.PI / 2);
    c.strokeStyle = '#42271F'; c.lineWidth = 3; c.strokeRect(-285, 300, 570, 50);
    [-285, 285].forEach((x) => disc(x, 325, 25, i % 2 ? '#c4513c' : '#5f8d5c', '#42271F'));
    c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(0, 230); c.lineTo(0, 480); c.moveTo(-14, 454); c.lineTo(0, 482); c.lineTo(14, 454);
    c.strokeStyle = '#B65A32'; c.stroke(); c.restore();
  }
  disc(500, 500, 150, null, '#9D4B2C'); disc(500, 500, 136, null, '#9D4B2C', 1);
  for (let i = 0; i < 16; i++) { c.save(); c.translate(500, 500); c.rotate(i * TAU / 16); c.fillStyle = 'rgba(184,75,50,.45)'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(0, i % 2 ? -90 : -135); c.lineTo(14, 0); c.fill(); c.restore(); }
  if (bare) return;
  const coin = (x, y, face, edge, r = 25) => { disc(x + 3, y + 6, r, 'rgba(66,39,31,.35)'); disc(x, y, r, face, edge); disc(x, y, r * .6, null, edge, 2); disc(x, y, r * .2, edge); };
  coin(500, 500, '#A73B43', '#FFC45C');
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; coin(500 + 52 * Math.cos(a), 500 + 52 * Math.sin(a), ...(i % 2 ? ['#3b2a29','#806a66'] : ['#FFF9E8','#b9ac95'])); }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12; const r = i % 2 ? 90 : 104; coin(500 + r * Math.cos(a), 500 + r * Math.sin(a), ...(i % 2 ? ['#FFF9E8','#b9ac95'] : ['#3b2a29','#806a66'])); }
  coin(500, 825, '#FFF0CC', '#236547', 32);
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
