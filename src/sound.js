export const prefs = (() => { try { return { sound: true, guide: true, calm: false, ...JSON.parse(localStorage.prefs || '{}') }; } catch { return { sound: true, guide: true, calm: false }; } })();
export const savePref = (k, v) => { prefs[k] = v; try { localStorage.prefs = JSON.stringify(prefs); } catch { /* storage blocked */ } document.body.classList.toggle('calm', prefs.calm); };
let audio;
export function beep(f, delay = 0) {
  if (!prefs.sound) return;
  try {
    audio ||= new AudioContext();
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.15);
  } catch { /* sound is optional */ }
}
export const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.15));
