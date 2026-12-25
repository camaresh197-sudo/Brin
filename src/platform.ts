/** Bridge to the Android shell. In a plain browser everything falls back to web APIs. */
interface NativeBridge { save(json: string): void; load(): string; vibrate(ms: number): void; insets(): string; exit(): void }
declare global { interface Window { Native?: NativeBridge; __back?: () => boolean; __pause?: () => void; __resume?: () => void } }
const KEY = 'gallowshand.save';
export const saveGame = (json: string) => { try { window.Native ? window.Native.save(json) : localStorage.setItem(KEY, json); } catch (e) { console.warn('save failed', e); } };
export const loadGame = (): string => { try { return (window.Native ? window.Native.load() : localStorage.getItem(KEY)) || ''; } catch { return ''; } };
export const vibrate = (ms: number) => { try { window.Native ? window.Native.vibrate(ms) : navigator.vibrate?.(ms); } catch { /* no motor */ } };
export function applyInsets() {
  try { const [t, r, b, l] = (window.Native?.insets() || '').split(',').map(Number); if (Number.isFinite(l)) for (const [k, v] of [['t', t], ['r', r], ['b', b], ['l', l]] as const) document.documentElement.style.setProperty(`--in-${k}`, `${v}px`); } catch { /* older shell */ }
}
export const exitApp = () => window.Native?.exit();
