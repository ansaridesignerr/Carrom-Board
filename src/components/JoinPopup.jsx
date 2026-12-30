import { useState } from 'react';
import { tokenFrom } from '../roomCode.js';
import '../pages/create.css';

export default function JoinPopup({ onClose, enter }) {
  const [code, setCode] = useState('');
  const ok = tokenFrom(code).length >= 32;
  const join = () => ok && enter(tokenFrom(code), false);
  return (
    <div className="modal join" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="join-box" role="dialog" aria-label="Join room">
        <button className="join-x" aria-label="Close" onClick={onClose}>✕</button>
        <h2>Join room</h2>
        <input autoFocus aria-label="Room code" placeholder="Enter room code" value={code} autoCapitalize="characters" autoComplete="off" onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && join()} />
        <button className="join-go" disabled={!ok} onClick={join}>Join</button>
      </div>
    </div>
  );
}
