import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/index.css';
import { prefs, savePref } from './sound.js';
savePref('calm', prefs.calm);
createRoot(document.getElementById('root')).render(<App />);
