import '@fontsource/rye/latin-400.css';
import '@fontsource/zilla-slab/latin-400.css';
import '@fontsource/zilla-slab/latin-600.css';
import '@fontsource/zilla-slab/latin-700.css';
import './ui/style.css';
import { App } from './ui/app';

const app = new App(document.getElementById('app')!);
(window as unknown as Record<string, unknown>).gallows = app;
