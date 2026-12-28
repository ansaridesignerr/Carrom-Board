import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { prefs, savePref, fanfare } from '../sound.js';

const HELP = ['Create a room and send the invite link to friends.', 'Pick a seat, press Ready, and the host starts.', 'On your turn, slide the striker sideways along your baseline.', 'Pull the striker back and let go to shoot. A longer pull hits harder.', 'Pocket your colour to shoot again. Team A is white, Team B is black.', 'After the red queen, pocket your own coin in the same or next shot to cover it.', 'Pocketing the striker is a foul and returns one of your coins.'];

export function Menu({ label = '⚙ Help and settings' }) {
  const [open, setOpen] = useState(false);
  const [, redraw] = useState(0);
  return <>
    <button aria-label="Help and settings" onClick={() => setOpen(true)}>{label}</button>
    {open && <div className="modal"><div>
      <h2>How to play</h2><ol>{HELP.map((h) => <li key={h}>{h}</li>)}</ol>
      {[['sound', 'Sound'], ['guide', 'Aim guide'], ['calm', 'Reduce animations']].map(([k, label]) => <label key={k}><input type="checkbox" checked={prefs[k]} onChange={(e) => { savePref(k, e.target.checked); redraw((n) => n + 1); }} /> {label}</label>)}
      <button onClick={() => setOpen(false)}>Close</button>
    </div></div>}
  </>;
}

export function Invite() {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const url = location.href;
  return <div className="row wrap">
    <button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => prompt('Copy this link', url))}>{copied ? 'Link copied' : 'Copy link'}</button>
    <button onClick={() => open(`https://wa.me/?text=${encodeURIComponent(`Play Carrom with me: ${url}`)}`, '_blank', 'noopener')}>WhatsApp</button>
    <button onClick={async () => setQr(qr ? '' : await QRCode.toDataURL(url))}>QR code</button>
    {qr && <img src={qr} alt="QR code for the invite link" />}
  </div>;
}

export function Winner({ team, names, score }) {
  useEffect(fanfare, []);
  return <div className="winner">
    {Array.from({ length: 30 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) / 5}s`, background: ['#FFC45C', '#E8873C', '#328B5B', '#FFF0CC'][i % 4] }} />)}
    <h1>🏆 Team {team ? 'B' : 'A'} wins</h1><p>{names}</p><p className="score">Team A {score[0]}, Team B {score[1]}</p><p>Good game, everyone.</p>
  </div>;
}
