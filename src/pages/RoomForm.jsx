import { useState } from 'react';
import { newToken, tokenFrom } from '../roomCode.js';
import CreateRoom from './CreateRoom.jsx';
import Avatar from '../components/Avatar.jsx';
export default function RoomForm({ go, me, setMe, room, setRoom, join, code = '', enter }) {
  const [roomCode, setCode] = useState(code);
  const [error, setError] = useState('');
  const submit = () => {
    if (!me.name.trim()) return setError('Enter a nickname to continue.');
    if (join && !roomCode.trim()) return setError('Enter the room code.');
    const token = join ? tokenFrom(roomCode) : newToken();
    enter(token, !join);
  };
  if (!join) return <CreateRoom go={go} me={me} room={room} setRoom={setRoom} submit={submit} error={error} />;
  return (
    <main className="page">
      <button className="back" onClick={() => go('/carrom')}>‹ Back</button>
      <h2>{join ? 'Join a room' : 'Create a private room'}</h2>
      <input placeholder="Nickname" aria-label="Nickname" maxLength={14} value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} />
      <div className="avatars">{Array.from({ length: 12 }, (_, i) => <button key={i} aria-pressed={me.avatar === i} onClick={() => setMe({ ...me, avatar: i })}><Avatar id={i} /></button>)}</div>
      {join ? <input placeholder="Invite link or code" aria-label="Invite link or code" value={roomCode} onChange={(e) => setCode(e.target.value)} /> : <>
        <div className="row">{[['1v1','2 players'],['2v2','4 players']].map(([m, n]) => <button key={m} aria-pressed={room.mode === m} onClick={() => setRoom({ ...room, mode: m })}>{m}<br /><small>{n}</small></button>)}</div>
        <p>Turn timer</p>
        <div className="row">{[15, 30, 60].map((t) => <button key={t} aria-pressed={room.timer === t} onClick={() => setRoom({ ...room, timer: t })}>{t}s</button>)}</div>
      </>}
      {error && <p role="alert">{error}</p>}
      <button className="big" onClick={submit}>{join ? 'Join room' : 'Create room'}</button>
    </main>
  );
}
