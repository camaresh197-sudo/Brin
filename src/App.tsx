import { useEffect, useState } from 'react';
import { PART_KEYS, PARTS, type PartKey } from './data';
import { NO_LOCKS, formatIdea, rerollPart, rollIdea, type Idea, type Locks } from './generator';
import ClipPreview from './ClipPreview';
import KeySettings from './KeySettings';
import { Capacitor } from '@capacitor/core';
import { chatWithFallback, designMessages, providerChain } from './llm';
import { loadKeys } from './keys';
import { addSaved, loadSaved, persistSaved, removeSaved, sameIdea, type SavedIdea } from './saved';

export default function App() {
  const [idea, setIdea] = useState<Idea>(() => rollIdea(null, NO_LOCKS));
  const [locks, setLocks] = useState<Locks>(NO_LOCKS);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<SavedIdea[]>(loadSaved);
  const [design, setDesign] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; text: string; note: string }>({
    state: 'idle',
    text: '',
    note: '',
  });

  useEffect(() => persistSaved(saved), [saved]);

  const alreadySaved = saved.some((entry) => sameIdea(entry.idea, idea));

  const roll = () => setIdea((prev) => rollIdea(prev, locks));

  const rerollOne = (key: PartKey) => setIdea((prev) => rerollPart(prev, key));

  const toggleLock = (key: PartKey) => setLocks((prev) => ({ ...prev, [key]: !prev[key] }));

  const saveCurrent = () => setSaved((prev) => addSaved(prev, idea));

  const removeOne = (id: string) => setSaved((prev) => removeSaved(prev, id));

  const clearAll = () => {
    if (window.confirm('Remove all saved ideas?')) setSaved([]);
  };

  const copyText = async (text: string, onDone?: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone?.();
    } catch {
      // Clipboard may be blocked; the user can still read the idea on screen.
    }
  };

  const generateDesign = async () => {
    setDesign({ state: 'loading', text: '', note: '' });
    try {
      if (Capacitor.isNativePlatform()) {
        // The app calls the model directly, with keys stored on this device.
        const chain = providerChain(loadKeys());
        const result = await chatWithFallback(chain, designMessages(idea, PART_KEYS), { maxTokens: 800 });
        setDesign({ state: 'done', text: result.text, note: `Written by ${result.provider}` });
        return;
      }
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea }),
      });
      const data = (await res.json()) as { text?: string; provider?: string; error?: string };
      if (!res.ok || !data.text) throw new Error(data.error ?? 'Generation failed.');
      setDesign({ state: 'done', text: data.text, note: `Written by ${data.provider}` });
    } catch (error) {
      setDesign({ state: 'error', text: '', note: error instanceof Error ? error.message : 'Generation failed.' });
    }
  };

  const copy = () =>
    copyText(formatIdea(idea), () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });

  return (
    <main className="app">
      <header>
        <h1>Brin</h1>
        <p className="tagline">Roll a game idea from five building blocks.</p>
      </header>

      <section className="cards" aria-label="Game idea">
        {PART_KEYS.map((key) => (
          <article key={key} className={`card${locks[key] ? ' locked' : ''}`}>
            <div className="card-head">
              <h2>{PARTS[key].label}</h2>
              <div className="card-actions">
                <button
                  type="button"
                  className="ghost"
                  aria-pressed={locks[key]}
                  aria-label={`${locks[key] ? 'Unlock' : 'Lock'} ${PARTS[key].label}`}
                  onClick={() => toggleLock(key)}
                >
                  {locks[key] ? 'Locked' : 'Lock'}
                </button>
                <button
                  type="button"
                  className="ghost"
                  aria-label={`Reroll ${PARTS[key].label}`}
                  disabled={locks[key]}
                  onClick={() => rerollOne(key)}
                >
                  Reroll
                </button>
              </div>
            </div>
            <p className="value">{idea[key]}</p>
            <p className="hint">{PARTS[key].hint}</p>
          </article>
        ))}
      </section>

      <div className="toolbar">
        <button type="button" className="primary" onClick={roll}>
          Roll all unlocked
        </button>
        <button type="button" onClick={copy}>
          {copied ? 'Copied!' : 'Copy idea'}
        </button>
        <button type="button" onClick={saveCurrent} disabled={alreadySaved}>
          {alreadySaved ? 'Saved' : 'Save idea'}
        </button>
        <button type="button" onClick={generateDesign} disabled={design.state === 'loading'}>
          {design.state === 'loading' ? 'Writing…' : 'Generate game design'}
        </button>
      </div>

      {design.state !== 'idle' && (
        <section className="design" aria-live="polite">
          <h2>Game design</h2>
          {design.state === 'error' ? (
            <p className="hint">{design.note}</p>
          ) : design.state === 'done' ? (
            <>
              <pre className="design-text">{design.text}</pre>
              <p className="hint">{design.note}</p>
            </>
          ) : (
            <p className="hint">Asking the model…</p>
          )}
        </section>
      )}

      {Capacitor.isNativePlatform() && <KeySettings />}

      <ClipPreview idea={idea} />

      <section className="saved" aria-labelledby="saved-heading">
        <div className="saved-head">
          <h2 id="saved-heading">Saved ideas ({saved.length})</h2>
          {saved.length > 0 && (
            <button type="button" className="ghost" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>

        {saved.length === 0 ? (
          <p className="empty">Nothing saved yet. Roll an idea you like and press Save idea.</p>
        ) : (
          <ul className="saved-list">
            {saved.map((entry) => (
              <li key={entry.id} className="saved-item">
                <dl>
                  {PART_KEYS.map((key) => (
                    <div key={key} className="saved-part">
                      <dt>{PARTS[key].label}</dt>
                      <dd>{entry.idea[key]}</dd>
                    </div>
                  ))}
                </dl>
                <div className="saved-actions">
                  <button type="button" className="ghost" onClick={() => setIdea({ ...entry.idea })}>
                    Use
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => copyText(formatIdea(entry.idea))}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    aria-label={`Remove saved idea: ${entry.idea.genre}, ${entry.idea.mechanic}`}
                    onClick={() => removeOne(entry.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
