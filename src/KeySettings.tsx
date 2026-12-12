import { useState } from 'react';
import { loadKeys, saveKeys, type ProviderKeys } from './keys';

/** App-only: enter the free provider keys. They are stored on this device. */
export default function KeySettings() {
  const [keys, setKeys] = useState<ProviderKeys>(loadKeys);
  const [message, setMessage] = useState('');

  return (
    <details className="keys">
      <summary>Provider keys (stored on this device)</summary>
      <p className="hint">Groq is tried first, then OpenRouter. Keys stay on this phone.</p>
      {(['groq', 'openrouter'] as const).map((provider) => (
        <label key={provider} className="keys-field">
          <span>{provider === 'groq' ? 'Groq' : 'OpenRouter'}</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={keys[provider]}
            onChange={(e) => setKeys({ ...keys, [provider]: e.target.value })}
          />
        </label>
      ))}
      <div className="keys-actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            saveKeys(keys);
            setMessage('Saved on this device.');
          }}
        >
          Save keys
        </button>
        <span role="status" className="hint">{message}</span>
      </div>
    </details>
  );
}
