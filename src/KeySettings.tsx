import { useState } from 'react';
import { clearKeys, loadKeys, saveKeys, type ProviderKeys } from './keys';

const LABELS: Record<keyof ProviderKeys, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
};

/** Lets the visitor enter their own free provider keys. Stored in this browser only. */
export default function KeySettings({ onChange }: { onChange: (keys: ProviderKeys) => void }) {
  const [saved, setSaved] = useState<ProviderKeys>(loadKeys);
  // Fields start empty so saved keys never appear in the page.
  const [draft, setDraft] = useState<ProviderKeys>({ groq: '', openrouter: '' });
  const [message, setMessage] = useState('');

  const save = () => {
    const next = {
      groq: draft.groq.trim() || saved.groq,
      openrouter: draft.openrouter.trim() || saved.openrouter,
    };
    saveKeys(next);
    setSaved(next);
    setDraft({ groq: '', openrouter: '' });
    onChange(next);
    setMessage('Saved in this browser.');
  };

  const clear = () => {
    const empty = { groq: '', openrouter: '' };
    clearKeys();
    setSaved(empty);
    setDraft(empty);
    onChange(empty);
    setMessage('Keys removed.');
  };

  return (
    <details className="keys">
      <summary>Provider keys</summary>
      <p className="hint">
        Optional. Keys are stored only in this browser and are sent only to the provider they belong to.
        Groq is tried first, then OpenRouter.
      </p>
      {(Object.keys(LABELS) as (keyof ProviderKeys)[]).map((provider) => (
        <label key={provider} className="keys-field">
          <span>
            {LABELS[provider]}{' '}
            <span className="hint">{saved[provider] ? '(set)' : '(not set)'}</span>
          </span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={draft[provider]}
            placeholder={saved[provider] ? 'Saved. Type to replace' : 'Paste key'}
            onChange={(e) => setDraft({ ...draft, [provider]: e.target.value })}
          />
        </label>
      ))}
      <div className="keys-actions">
        <button type="button" className="primary" onClick={save}>
          Save keys
        </button>
        <button type="button" onClick={clear}>
          Clear keys
        </button>
        <span role="status" className="hint">{message}</span>
      </div>
    </details>
  );
}
