import Avatar from './Avatar.jsx';
import './Collected.jsx';
import './arena.css';

export default function Players({ seats, s, online, local, ring }) {
  const duo = seats.length === 4;
  const player = (i) => {
    const p = seats[i];
    if (!p) return null;
    const away = !local && !online.includes(p.id);
    return (
      <div key={i} className={`pl${s.turn === i ? ' active' : ''}${away ? ' away' : ''}`}>
        <span className="who"><b>{p.name}</b>{s.combo?.seat === i && s.combo.n > 1 && <span key={s.combo.n} className="combo" role="status">{s.combo.n}x combo</span>}</span>
        <span className="face">
          <Avatar id={p.avatar} size={duo ? 34 : 62} />
          {s.turn === i && s.winner === null && <svg viewBox="0 0 40 40" aria-label="Turn timer"><circle ref={ring} cx="20" cy="20" r="18" pathLength="100" /></svg>}
          {duo && <em className={i % 2 ? 'tb' : 'ta'}>{i % 2 ? 'B' : 'A'}</em>}
        </span>
        {away && <small>Offline</small>}
      </div>
    );
  };
  const pill = (team) => {
    const c = team ? 'b' : 'w', n = s.coins.filter((k) => !k.on && k.c === c).length;
    const owner = s.queen ?? (s.pending ? s.turn % 2 : null);
    return (
      <div className="pill">
        <i data-row={team} className={`disc ${c}`} /><strong key={n}>{n}</strong>
        {owner === team && !s.coins[0].on && <i data-coin="0" className={`disc q ${s.queen === null ? 'pending' : 'secured'}`} aria-label={s.queen === null ? 'Queen, not yet covered' : 'Queen secured'} />}
      </div>
    );
  };
  return (
    <div className={`teams ${duo ? 'duo' : 'solo'}`}>
      {[0, 1].map((team) => (
        <div key={team} className={`side s${team}`}>
          <div className="faces">{player(team)}{duo && player(team + 2)}</div>
          {pill(team)}
        </div>))}
    </div>
  );
}
