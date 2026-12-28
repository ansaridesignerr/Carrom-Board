import { Menu } from '../components/Extras.jsx';
import { InstallButton } from '../components/Pwa.jsx';
import { useSocial } from '../social/Social.jsx';
import { BRAND } from '../config/brand.js';
import scene from '../assets/home/scene.webp';
import logo from '../assets/home/logo.webp';
import profile from '../assets/home/profile.webp';
import settings from '../assets/home/settings.webp';
import createArt from '../assets/home/create.webp';
import joinArt from '../assets/home/join.webp';
import practiceArt from '../assets/home/practice.webp';
import friendsArt from '../assets/home/friends.webp';
import installArt from '../assets/home/install.webp';
import './home.css';

const Card = ({ kind, art, label, ...props }) => (
  <button className={`hc ${kind}`} {...props}><img src={art} alt="" /><span>{label}</span></button>
);

export default function Home({ go }) {
  const social = useSocial();
  return (
    <main className="home">
      <header className="h-top">
        <img className="h-scene" src={scene} alt="" />
        <h1><img src={logo} alt={BRAND.name} /></h1>
        <p>{BRAND.tagline}</p>
        <nav>
          <button className="h-icon" aria-label="Profile" onClick={() => social.show('Me')}><img src={profile} alt="" /></button>
          <div className="h-gear"><Menu label={<img src={settings} alt="" />} /></div>
        </nav>
      </header>
      <div className="h-cards">
        <Card kind="big blue" art={createArt} label="Create room" onClick={() => go('/create')} />
        <Card kind="big lime" art={joinArt} label="Join room" onClick={() => go('/join')} />
        <Card kind="small orange" art={practiceArt} label="Practice on this device" onClick={() => go('/practice')} />
        <Card kind="small purple" art={friendsArt} label={social.badge ? `Friends (${social.badge} new)` : 'Friends'} onClick={() => social.show('Friends')} />
        <InstallButton className="hc small cyan"><img src={installArt} alt="" /><span>Install app</span></InstallButton>
      </div>
      <footer>Friends only. No account needed.</footer>
    </main>
  );
}
