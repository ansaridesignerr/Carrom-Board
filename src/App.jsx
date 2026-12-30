import { useEffect, useRef, useState } from 'react';
import Social from './social/Social.jsx';
import Games from './pages/Games.jsx';
import SnakeLudo, { SnakeInvite } from './games/snake-ludo/SnakeLudo.jsx';
import Home from './pages/Home.jsx';
import RoomForm from './pages/RoomForm.jsx';
import Room from './pages/Room.jsx';

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const [me, setMe] = useState(() => { try { return JSON.parse(localStorage.me); } catch { return { name: '', avatar: 0 }; } });
  useEffect(() => { try { localStorage.me = JSON.stringify(me); } catch { /* storage blocked */ } }, [me]);
  const [create, setCreate] = useState(false);
  const [room, setRoom] = useState({ mode: '1v1', timer: 30 });
  const [joined, setJoined] = useState('');
  const current = useRef(path);
  const go = (p) => { history.pushState({}, '', p); current.current = p; setPath(p); setJoined(''); };
  useEffect(() => { const pop = () => { if (location.pathname === current.current) return; current.current = location.pathname; setPath(location.pathname); setJoined(''); }; addEventListener('popstate', pop); return () => removeEventListener('popstate', pop); }, []);
  const enter = (t, isNew) => { go(`/room/${t}`); setJoined(t); setCreate(isNew); };
  const props = { go, me, setMe, room, setRoom, enter };
  const page = () => {
  const token = path.startsWith('/room/') ? path.split('/')[2] : '';
  if (token) return joined === token ? <Room key={token} {...props} token={token} create={create} /> : <RoomForm {...props} join code={token} />;
  if (path === '/practice') return <Room {...props} me={{ ...me, name: me.name || 'Player 1' }} />;
  if (path === '/create') return <RoomForm {...props} />;
  if (path === '/join') return <RoomForm {...props} join />;
  if (path === '/carrom') return <Home {...props} />;
  if (path.startsWith('/snake-ludo')) return <SnakeLudo {...props} code={(path.split('/')[3] || '').toUpperCase()} />;
  return <Games {...props} />;
  };
  return <Social {...props}>{page()}<SnakeInvite {...props} /></Social>;
}
