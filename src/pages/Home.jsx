import Board from '../components/Board.jsx';
import { Menu } from '../components/Extras.jsx';
import { InstallButton } from '../components/Pwa.jsx';
import { useSocial } from '../social/Social.jsx';
import { BRAND } from '../config/brand.js';
export default function Home({ go }) {
  const social = useSocial();
  return (
    <main className="page">
      <h1>{BRAND.name}</h1><p>{BRAND.tagline}</p>
      <div className="hero"><Board /></div>
      <button className="big" onClick={() => go('/create')}>Create room</button>
      <button className="big green" onClick={() => go('/join')}>Join room</button>
      <button onClick={() => go('/practice')}>Practice on this device</button>
      <button onClick={social.show}>👥 Friends and profile{social.badge ? ` (${social.badge} new)` : ''}</button>
      <InstallButton />
      <Menu />
      <small>Friends only. No account needed.</small>
    </main>
  );
}
