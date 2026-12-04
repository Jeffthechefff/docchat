import { useState } from 'react';

function LoginForm({ onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;

    setError('');
    setBusy(true);

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(typeof data.error === 'string'
          ? data.error
          : 'Unable to log in. Please try again.');
        return;
      }

      if (!data.id || typeof data.name !== 'string') {
        setError('Unable to log in. Please try again.');
        return;
      }

      onLoggedIn(data);
    } catch {
      setError('Unable to complete your request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} aria-busy={busy}>
      <fieldset className="auth-fields" disabled={busy}>
        <legend className="sr-only">Login details</legend>

        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="login-password">Password</label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </fieldset>

      {error && <p className="error-message" role="alert">{error}</p>}

      <button className="primary-button" type="submit" disabled={busy}>
        {busy ? 'Logging in...' : 'Log in'}
      </button>
    </form>
  );
}

export default LoginForm;
