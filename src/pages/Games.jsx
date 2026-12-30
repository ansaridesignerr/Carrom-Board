import { useSocial } from '../social/Social.jsx';
import { Menu } from '../components/Extras.jsx';
import { InstallButton } from '../components/Pwa.jsx';
import top from '../assets/lobby/top.webp';
import carrom from '../assets/lobby/carrom.webp';
import snake from '../assets/lobby/snake.webp';
import gap from '../assets/lobby/gap.webp';
import nav from '../assets/lobby/nav.webp';
import './games.css';

// Tap area over the artwork. Position and size are percentages of the image slice.
const Spot = ({ x, y, w, h, label, ...props }) => (
  <button className="spot" aria-label={label} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} {...props} />
);

export default function Games({ go }) {
  const social = useSocial();
  return (
    <main className="lobby">
      <div className="slice">
        <img src={top} alt="Carrom Club and Snake &amp; Ladder. Play games, connect friends, have fun. Choose your game." />
        <Spot x={77} y={3} w={10} h={19} label="Profile" onClick={() => social.show('Me')} />
        <div className="gear"><Menu label={<span className="sr">Settings</span>} /></div>
      </div>
      <div className="slice">
        <img src={carrom} alt="" />
        <Spot x={4.5} y={2} w={91} h={94} label="Play Carrom Club" onClick={() => go('/carrom')} />
      </div>
      <div className="slice">
        <img src={snake} alt="" />
        <Spot x={4.5} y={3} w={91} h={93} label="Play Snake and Ladder" onClick={() => go('/snake-ludo')} />
      </div>
      <div className="fill" style={{ backgroundImage: `url(${gap})` }}>
        <InstallButton className="lobby-install" />
      </div>
      <nav className="slice bar">
        <img src={nav} alt="" />
        <Spot x={0} y={0} w={25} h={100} label="Home" aria-current="page" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} />
        <Spot x={25} y={0} w={25} h={100} label="Friends" onClick={() => social.show('Friends')} />
        <Spot x={50} y={0} w={25} h={100} label="Recent" onClick={() => social.show('Recent')} />
        <Spot x={75} y={0} w={25} h={100} label="Profile" onClick={() => social.show('Me')} />
        {social.badge ? <em>{social.badge}</em> : null}
      </nav>
    </main>
  );
}
