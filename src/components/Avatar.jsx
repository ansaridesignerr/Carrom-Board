const COLORS = ['#E8873C','#328B5B','#A73B43','#4C7FB0','#8A5BA6','#C79A2B'];
export default function Avatar({ id = 0, size = 52 }) {
  const ear = id % 2;
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" role="img" aria-label={`Avatar ${id + 1}`}>
      <circle cx="30" cy="30" r="29" fill={COLORS[id % 6]} stroke="#FFC45C" strokeWidth="2" />
      {[18, 42].map((x) => ear ? <ellipse key={x} cx={x} cy="15" rx="6" ry="12" fill="#FFF0CC" /> : <circle key={x} cx={x} cy="19" r="8" fill="#FFF0CC" />)}
      <circle cx="30" cy="35" r="18" fill="#FFF0CC" />
      {[23, 37].map((x) => id < 6 ? <circle key={x} cx={x} cy="32" r="3" fill="#42271F" /> : <path key={x} d={`M${x-4} 33q4-6 8 0`} stroke="#42271F" strokeWidth="2.5" fill="none" />)}
      <path d="M23 41q7 7 14 0" stroke="#42271F" strokeWidth="2.5" fill="none" />
    </svg>
  );
}
