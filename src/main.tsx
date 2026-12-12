import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App';
import DeviceGate from './DeviceGate';
import Gate from './Gate';
import './styles.css';

// The phone app signs in with a password stored on the device. The web version
// signs in against the server.
const Lock = Capacitor.isNativePlatform() ? DeviceGate : Gate;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Lock>
      <App />
    </Lock>
  </StrictMode>,
);
