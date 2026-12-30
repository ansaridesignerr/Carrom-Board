import { useEffect, useState } from 'react';
import { EMOJIS, QUICK } from '../config/brand.js';

export default function ChatDock({ log, onSend }) {
  const [panel, setPanel] = useState('');
  const [text, setText] = useState('');
  const [pop, setPop] = useState(null);
  const last = log[log.length - 1];
  useEffect(() => { if (last) setPop(last); }, [last?.k]);
  useEffect(() => { if (!pop) return; const t = setTimeout(() => setPop(null), 2500); return () => clearTimeout(t); }, [pop]);
  const send = (m) => { if (!m.trim()) return; onSend(m.trim()); setText(''); };
  const toggle = (p) => setPanel(panel === p ? '' : p);
  return (
    <section className="dock">
      {panel && <div className="backdrop" onClick={() => setPanel('')} />}
      {pop && <div key={pop.k} className="bubble">{pop.name}: {pop.text}</div>}
      {panel === 'emoji' && <div className="sheet grid"><div className="close"><button aria-label="Close" onClick={() => setPanel('')}>✕</button></div>{EMOJIS.map((e) => <button key={e} onClick={() => send(e)}>{e}</button>)}</div>}
      {panel === 'quick' && <div className="sheet"><div className="close"><button aria-label="Close" onClick={() => setPanel('')}>✕</button></div>{QUICK.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>}
      {panel === 'chat' && <div className="sheet"><div className="close"><button aria-label="Close" onClick={() => setPanel('')}>✕</button></div><div className="log">{log.length ? log.map((m, i) => <p key={i}><b>{m.name}:</b> {m.text}</p>) : <p>No messages yet. Say hello.</p>}</div>
        <input value={text} maxLength={120} placeholder="Message" aria-label="Message" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send(text)} /><button onClick={() => send(text)}>Send</button></div>}
      <nav className="row">{[['chat','💬','Chat'],['emoji','😊','Emoji'],['quick','⚡','Quick']].map(([p, i, l]) => <button key={p} aria-pressed={panel === p} aria-label={l} onClick={() => toggle(p)}>{i}<span> {l}</span></button>)}</nav>
    </section>
  );
}
