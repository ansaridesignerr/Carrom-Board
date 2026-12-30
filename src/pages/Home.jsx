import { useState } from 'react';
import JoinPopup from '../components/JoinPopup.jsx';
import { Menu } from '../components/Extras.jsx';
import { InstallButton } from '../components/Pwa.jsx';
import { useSocial } from '../social/Social.jsx';
import { BRAND } from '../config/brand.js';
import hero from '../assets/lounge/hero.webp';
import floor from '../assets/lounge/floor.webp';
import profile from '../assets/lounge/profile.webp';
import settings from '../assets/lounge/settings.webp';
import createArt from '../assets/lounge/create.webp';
import joinArt from '../assets/lounge/join.webp';
import practiceArt from '../assets/lounge/practice.webp';
import friendsArt from '../assets/lounge/friends.webp';
import './home.css';

const Card = ({ art, label, badge, ...props }) => (
  <button className="hc" style={{ backgroundImage: `url(${art})` }} {...props}>
    <span>{label}</span>{badge ? <em>{badge} new</em> : null}
  </button>
);

export default function Home({ go, enter }) {
  const [joining, setJoining] = useState(false);
  const social = useSocial();
  return (
    <main className="home" style={{ '--floor': `url(${floor})` }}>
      <header className="h-top">
        {/* The logo and tagline are part of this artwork, so they scale with it. */}
        <img className="h-hero" src={hero} alt="" />
        <h1 className="h-sr">{BRAND.name}</h1>
        <p className="h-sr">{BRAND.tagline}</p>
        <nav>
          <button className="h-icon" aria-label="All games" onClick={() => go('/')}>🏠</button>
          <button className="h-icon" aria-label="Profile" onClick={() => social.show('Me')}><img src={profile} alt="" /></button>
          <div className="h-gear"><Menu label={<img src={settings} alt="Settings" />} /></div>
        </nav>
      </header>
      <div className="h-cards">
        <Card art={createArt} label="Create room" onClick={() => go('/create')} />
        <Card art={joinArt} label="Join room" onClick={() => setJoining(true)} />
        <Card art={practiceArt} label={'Practice on\nthis device'} onClick={() => go('/practice')} />
        <Card art={friendsArt} label="Friends" badge={social.badge} onClick={() => social.show('Friends')} />
      </div>
      <InstallButton className="h-install" />
      {joining && <JoinPopup enter={enter} onClose={() => setJoining(false)} />}
      <footer>Friends only. No account needed.</footer>
    </main>
  );
}
