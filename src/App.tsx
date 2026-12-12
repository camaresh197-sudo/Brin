import { useState } from 'react';
import { PART_KEYS, PARTS, type PartKey } from './data';
import { NO_LOCKS, formatIdea, rerollPart, rollIdea, type Idea, type Locks } from './generator';

export default function App() {
  const [idea, setIdea] = useState<Idea>(() => rollIdea(null, NO_LOCKS));
  const [locks, setLocks] = useState<Locks>(NO_LOCKS);
  const [copied, setCopied] = useState(false);

  const roll = () => setIdea((prev) => rollIdea(prev, locks));

  const rerollOne = (key: PartKey) => setIdea((prev) => rerollPart(prev, key));

  const toggleLock = (key: PartKey) => setLocks((prev) => ({ ...prev, [key]: !prev[key] }));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatIdea(idea));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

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
      </div>
    </main>
  );
}
