import { useEffect, useState, type ReactNode } from 'react';

type Status = 'checking' | 'out' | 'in';

/** Shows the login form until the server confirms a session. */
export default function Gate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    fetch('/api/session')
      .then((r) => r.json())
      .then((data: { authenticated?: boolean }) => setStatus(data.authenticated ? 'in' : 'out'))
      .catch(() => setStatus('out'));
  }, []);

  if (status === 'checking') return <p className="hint gate">Loading…</p>;
  if (status === 'out') return <Login onLoggedIn={() => setStatus('in')} />;

  const logout = async () => {
    await fetch('/api/logout', { method: 'POST' });
    setStatus('out');
  };

  return (
    <>
      <div className="logout-row">
        <button type="button" className="ghost" onClick={logout}>
          Log out
        </button>
      </div>
      {children}
    </>
  );
}

function Login({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        setPassword('');
        onLoggedIn();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'Log in failed.');
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login" onSubmit={submit}>
      <h1>Brin</h1>
      <label className="keys-field">
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
      </label>
      <div className="keys-actions">
        <button type="submit" className="primary" disabled={busy || !password}>
          Log in
        </button>
        <span role="alert" className="hint">{error}</span>
      </div>
    </form>
  );
}
