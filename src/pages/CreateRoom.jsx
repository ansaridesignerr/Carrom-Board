import BoardArt from '../components/BoardArt.jsx';
import Avatar from '../components/Avatar.jsx';
import { Menu } from '../components/Extras.jsx';
import { useSocial } from '../social/Social.jsx';
import './create.css';

const TIMES = [15, 30, 60];

export default function CreateRoom({ go, me, room, setRoom, submit, error }) {
  const social = useSocial();
  const i = TIMES.indexOf(room.timer);
  const time = (step) => setRoom({ ...room, timer: TIMES[i + step] });
  return (
    <main className="cr">
      <header>
        <div className="cr-help"><Menu label="?" /></div>
        <h2>Carrom</h2>
        <button className="cr-x" aria-label="Back" onClick={() => go('/carrom')}>✕</button>
      </header>
      <div className="cr-modes">
        {[['1v1', '1 VS 1', '2'], ['2v2', 'Team', 'VS']].map(([m, label, badge]) => (
          <button key={m} aria-pressed={room.mode === m} onClick={() => setRoom({ ...room, mode: m })}>
            <span className="cr-art"><BoardArt /><b>{badge}</b></span>{label}
          </button>))}
      </div>
      <section className="cr-panel">
        <p>Strike, pocket, and have fun in Carrom!</p>
        <div className="cr-board"><BoardArt /></div>
        <div className="cr-step">
          <button aria-label="Less time" disabled={i <= 0} onClick={() => time(-1)}>−</button>
          <output>⏱ {room.timer}s<small>Turn timer</small></output>
          <button aria-label="More time" disabled={i >= TIMES.length - 1} onClick={() => time(1)}>+</button>
        </div>
      </section>
      <button className="cr-me" onClick={() => social.show('Me')}><Avatar id={me.avatar} size={34} />{me.name || 'Set your name'} ✎</button>
      {error && <p role="alert">{error}</p>}
      <div className="cr-actions">
        <button onClick={() => go('/practice')}>Practice</button>
        <button onClick={submit}>Create</button>
      </div>
    </main>
  );
}
