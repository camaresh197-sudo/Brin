import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './ui/style.css';
import { App } from './ui/app';

try { new App().start(); } catch (e) {
  document.getElementById('ui')!.innerHTML = '<p style="padding:20vh 24px">Demiurge needs WebGL 2. Update Android System WebView from the Play Store, then open the game again.</p>';
  console.error(e);
}
