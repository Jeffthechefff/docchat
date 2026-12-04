import { useState } from 'react';

function RegisterForm({ onLoggedIn, disabled = false }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || disabled) return;

    setError('');
    setBusy(true);

    try {
      const response = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(typeof data.error === 'string'
          ? data.error
          : 'Unable to create your account. Please try again.');
        return;
      }

      if (!data.id || typeof data.name !== 'string') {
        setError('Unable to create your account. Please try again.');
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
      <fieldset className="auth-fields" disabled={busy || disabled}>
        <legend className="sr-only">Registration details</legend>

        <label htmlFor="register-name">Name</label>
        <input
          id="register-name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />

        <label htmlFor="register-email">Email</label>
        <input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="register-password">Password</label>
        <input
          id="register-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          maxLength={72}
          aria-describedby="register-password-hint"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <small id="register-password-hint">Use at least 6 characters.</small>
      </fieldset>

      {error && <p className="error-message" role="alert">{error}</p>}

      {disabled && (
        <p role="note">Sign-up is closed for this educational demo. Log in with an existing account.</p>
      )}

      <button className="primary-button" type="submit" disabled={busy || disabled}>
        {busy ? 'Creating account...' : 'Create account'}
      </button>
    </form>
  );
}

export default RegisterForm;
