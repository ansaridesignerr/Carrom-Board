import { useEffect, useState } from 'react';
import { installPrompt, install } from '../pwa.js';

const useEvents = (names, read) => {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const on = () => setValue(read());
    names.forEach((n) => addEventListener(n, on)); on();
    return () => names.forEach((n) => removeEventListener(n, on));
  }, []);
  return value;
};

export function InstallButton() {
  const ready = useEvents(['installchange'], () => !!installPrompt);
  if (!ready || matchMedia('(display-mode: standalone)').matches) return null;
  return <button onClick={install}>⬇ Install app</button>;
}

export function OfflineNotice() {
  const online = useEvents(['online', 'offline'], () => navigator.onLine);
  return online ? null : <div className="offline" role="alert">You are offline. Connect to the internet to play with friends.</div>;
}
