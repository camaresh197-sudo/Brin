import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

type Status = 'checking' | 'out' | 'in';

async function postJson<T>(url: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, data };
}

/** Shows the login form until the server confirms a session. */
export default function Gate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [passkeyCount, setPasskeyCount] = useState(0);
  const [hasPassword, setHasPassword] = useState(true);

  useEffect(() => {
    fetch('/api/session')
      .then((r) => r.json())
      .then((data: { authenticated?: boolean; passkeys?: number; hasPassword?: boolean }) => {
        setPasskeyCount(data.passkeys ?? 0);
        setHasPassword(data.hasPassword ?? false);
        setStatus(data.authenticated ? 'in' : 'out');
      })
      .catch(() => setStatus('out'));
  }, []);

  if (status === 'checking') return <p className="hint gate">Loading…</p>;
  if (status === 'out') {
    return (
      <Login
        passkeyCount={passkeyCount}
        hasPassword={hasPassword}
        onLoggedIn={() => setStatus('in')}
      />
    );
  }

  return (
    <>
      <div className="logout-row">
        <PasskeyAdder />
        <button
          type="button"
          className="ghost"
          onClick={async () => {
            await postJson('/api/logout');
            const session = (await fetch('/api/session').then((r) => r.json())) as { passkeys?: number; hasPassword?: boolean };
            setPasskeyCount(session.passkeys ?? 0);
            setHasPassword(session.hasPassword ?? false);
            setStatus('out');
          }}
        >
          Log out
        </button>
      </div>
      {children}
    </>
  );
}

function PasskeyAdder() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    setMessage('');
    try {
      const options = await postJson<Record<string, unknown>>('/api/passkey/register/options');
      if (!options.ok) throw new Error(options.data.error ?? 'Could not start.');
      const response = await startRegistration({ optionsJSON: options.data as never });
      const done = await postJson<{ added?: boolean }>('/api/passkey/register/verify', response);
      setMessage(done.ok ? 'Passkey added.' : done.data.error ?? 'Could not add passkey.');
    } catch {
      setMessage('Passkey setup was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="passkey-add">
      <span role="status" className="hint">{message}</span>
      <button type="button" className="ghost" onClick={add} disabled={busy}>
        Add passkey
      </button>
    </span>
  );
}

function Login({ passkeyCount, hasPassword, onLoggedIn }: { passkeyCount: number; hasPassword: boolean; onLoggedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await postJson<{ authenticated?: boolean }>('/api/login', { password });
      if (res.ok) {
        setPassword('');
        onLoggedIn();
      } else {
        setError(res.data.error ?? 'Log in failed.');
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  const signInWithPasskey = async () => {
    setBusy(true);
    setError('');
    try {
      const options = await postJson<Record<string, unknown>>('/api/passkey/login/options');
      if (!options.ok) throw new Error(options.data.error ?? 'Passkey sign-in unavailable.');
      const response = await startAuthentication({ optionsJSON: options.data as never });
      const res = await postJson<{ authenticated?: boolean }>('/api/passkey/login/verify', response);
      if (res.ok) onLoggedIn();
      else setError(res.data.error ?? 'Passkey sign-in failed.');
    } catch {
      setError('Passkey sign-in was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <form className="login" onSubmit={submit}>
      <h1>Brin</h1>
      {passkeyCount > 0 && (
        <button type="button" className="primary wide" onClick={signInWithPasskey} disabled={busy}>
          Sign in with passkey
        </button>
      )}
      <label className="keys-field">
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus={passkeyCount === 0}
        />
      </label>
      <div className="keys-actions">
        <button type="submit" disabled={busy || !password}>
          Log in with password
        </button>
        <span role="alert" className="hint">{error}</span>
      </div>
    </form>
    <div className="login"><ResetByEmail firstTime={!hasPassword} /></div>
    </>
  );
}

/** Emails a code to the owner, then sets a new password with it. */
function ResetByEmail({ firstTime }: { firstTime: boolean }) {
  const [open, setOpen] = useState(firstTime);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const sendCode = async () => {
    setBusy(true);
    setMessage('');
    const res = await postJson<{ sent?: boolean }>('/api/setup/send-code');
    setBusy(false);
    if (res.ok) {
      setCodeSent(true);
      setMessage('Code sent to your email. It expires in 10 minutes.');
    } else {
      setMessage(res.data.error ?? 'Could not send the code.');
    }
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const res = await postJson<{ reset?: boolean }>('/api/setup/confirm', { code, password: newPassword });
    setBusy(false);
    if (res.ok) {
      setCodeSent(false);
      setCode('');
      setNewPassword('');
      setOpen(false);
      setMessage('Password saved. Log in with it now.');
    } else {
      setMessage(res.data.error ?? 'Could not set the password.');
    }
  };

  if (!open) {
    return (
      <button type="button" className="ghost link" onClick={() => setOpen(true)}>
        Set or reset password by email
      </button>
    );
  }

  return (
    <div className="reset">
      <h2>{firstTime ? 'Set your password' : 'Reset password by email'}</h2>
      {!codeSent ? (
        <button type="button" onClick={sendCode} disabled={busy}>
          Email me a code
        </button>
      ) : (
        <form onSubmit={confirm}>
          <label className="keys-field">
            <span>Code from email</span>
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <label className="keys-field">
            <span>New password (10+ characters)</span>
            <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </label>
          <div className="keys-actions">
            <button type="submit" className="primary" disabled={busy || !code || newPassword.length < 10}>
              Save password
            </button>
            <button type="button" className="ghost" onClick={sendCode} disabled={busy}>
              Send a new code
            </button>
          </div>
        </form>
      )}
      <p role="status" className="hint">{message}</p>
    </div>
  );
}
