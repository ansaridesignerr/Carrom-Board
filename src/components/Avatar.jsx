// 12 original cat avatars: [background, fur, muzzle, patch, eyes, accessory]
const CATS = [
  ['#7ed6ff', '#ffb347', '#fff1d6', '#e8862a', 'big', ''], ['#ffb3d1', '#ffffff', '#fff', '', 'big', 'bow'],
  ['#c7a6ff', '#8d8fa3', '#eef0f6', '#66687c', 'happy', ''], ['#ffe27a', '#4a4458', '#efeaf5', '', 'big', 'bell'],
  ['#9be58a', '#fff3df', '#fff', '#f29b38', 'wink', ''], ['#ffc2a1', '#c98a5a', '#fbe6d2', '#8a5533', 'big', 'flower'],
  ['#8fe3d9', '#f6d7a7', '#fff6e8', '#7a4a32', 'happy', 'bow'], ['#a9c8ff', '#ffffff', '#fff', '#4a4458', 'wink', 'bell'],
  ['#ff9e9e', '#ffd36b', '#fff5d6', '#f0a020', 'happy', 'crown'], ['#d5f28a', '#b7bccb', '#fff', '', 'big', 'glasses'],
  ['#ffd1f0', '#f4a7b9', '#ffeef2', '#dd7f98', 'wink', 'flower'], ['#b8b5ff', '#5b4a42', '#f3e3d3', '#2f2420', 'big', 'crown'],
];
const INK = '#3a2430';

export default function Avatar({ id = 0, size = 52 }) {
  const [bg, fur, muzzle, patch, eyes, extra] = CATS[id % CATS.length];
  const eye = (x, open) => open
    ? <g key={x}><ellipse cx={x} cy="53" rx="6.5" ry="8" fill={INK} /><circle cx={x + 2.2} cy="50" r="2.8" fill="#fff" /><circle cx={x - 2} cy="56" r="1.3" fill="#fff" /></g>
    : <path key={x} d={`M${x - 7} 55q7-9 14 0`} stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Cat avatar ${(id % CATS.length) + 1}`}>
      <circle cx="50" cy="50" r="48" fill={bg} stroke="#fff" strokeWidth="4" />
      <path d="M19 47Q16 13 25 15Q37 19 45 30ZM81 47Q84 13 75 15Q63 19 55 30Z" fill={fur} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 35Q22 21 27 22L37 30ZM76 35Q78 21 73 22L63 30Z" fill="#ff9fb5" />
      <ellipse cx="50" cy="58" rx="34" ry="29" fill={fur} stroke={INK} strokeWidth="2.5" />
      {patch && <path d="M43 30l3 13 4-13 4 13 3-13q-7-2-14 0zM18 52q10-24 24-17q-4 16-24 17z" fill={patch} />}
      <ellipse cx="50" cy="69" rx="17" ry="12" fill={muzzle} />
      {eye(36, eyes !== 'happy')}{eye(64, eyes === 'big')}
      <ellipse cx="26" cy="66" rx="6" ry="4" fill="#ff7f9f" opacity=".6" /><ellipse cx="74" cy="66" rx="6" ry="4" fill="#ff7f9f" opacity=".6" />
      <path d="M46 63h8l-4 5z" fill="#ff6f91" />
      <path d="M50 68q-1 7-8 4M50 68q1 7 8 4" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M22 70L6 68M23 74L8 79M78 70L94 68M77 74L92 79" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {extra === 'bow' && <path d="M70 30l-13-8v17zM70 30l13-8v17z" fill="#ff3d7f" stroke="#fff" strokeWidth="2" />}
      {extra === 'bell' && <g><path d="M30 84q20 9 40 0" stroke="#e8354a" strokeWidth="6" fill="none" /><circle cx="50" cy="90" r="6" fill="#ffd21f" stroke={INK} strokeWidth="1.5" /></g>}
      {extra === 'flower' && <g fill="#fff">{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx="73" cy="24" r="6" transform={`rotate(${a} 73 31)`} />)}<circle cx="73" cy="31" r="5" fill="#ffc400" /></g>}
      {extra === 'crown' && <path d="M35 29l-2-19 10 9 7-13 7 13 10-9-2 19z" fill="#ffd21f" stroke="#a86b00" strokeWidth="2" strokeLinejoin="round" />}
      {extra === 'glasses' && <path d="M25 53a11 11 0 1022 0a11 11 0 10-22 0M53 53a11 11 0 1022 0a11 11 0 10-22 0M47 52h6" stroke="#1d5fd0" strokeWidth="3" fill="none" />}
    </svg>
  );
}
