import { useState, type FormEvent, type ReactNode } from 'react';
import { checkDevicePassword, hasDevicePassword, setDevicePassword } from './deviceAuth';

type Status = 'out' | 'in';

/** App-only sign-in: a password stored on this device. */
export default function DeviceGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('out');
  const [setup] = useState(() => !hasDevicePassword());

  if (status === 'in') {
    return (
      <>
        <div className="logout-row">
          <button type="button" className="ghost" onClick={() => setStatus('out')}>
            Lock
          </button>
        </div>
        {children}
      </>
    );
  }

  return setup ? (
    <SetPassword onDone={() => setStatus('in')} />
  ) : (
    <Unlock onUnlocked={() => setStatus('in')} />
  );
}

function SetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 10) return setError('Use at least 10 characters.');
    if (password !== again) return setError('The two entries do not match.');
    setBusy(true);
    await setDevicePassword(password);
    setBusy(false);
    onDone();
  };

  return (
    <form className="login" onSubmit={submit}>
      <h1>Brin</h1>
      <p className="hint">Choose a password for this app. It is stored on this device only.</p>
      <label className="keys-field">
        <span>New password (10+ characters)</span>
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className="keys-field">
        <span>Type it again</span>
        <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      <div className="keys-actions">
        <button type="submit" className="primary" disabled={busy || !password || !again}>
          Save password
        </button>
        <span role="alert" className="hint">{error}</span>
      </div>
    </form>
  );
}

function Unlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const ok = await checkDevicePassword(password);
    setBusy(false);
    if (ok) {
      setPassword('');
      onUnlocked();
    } else {
      setError('Wrong password.');
    }
  };

  return (
    <form className="login" onSubmit={submit}>
      <h1>Brin</h1>
      <label className="keys-field">
        <span>Password</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      </label>
      <div className="keys-actions">
        <button type="submit" className="primary" disabled={busy || !password}>
          Unlock
        </button>
        <span role="alert" className="hint">{error}</span>
      </div>
    </form>
  );
}
