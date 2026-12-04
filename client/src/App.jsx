import { useCallback, useEffect, useState } from 'react';
import LoginForm from './components/LoginForm.jsx';
import RegisterForm from './components/RegisterForm.jsx';
import DocumentWorkspace from './components/DocumentWorkspace.jsx';

function App() {
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [pageError, setPageError] = useState('');
  const [registrationOpen, setRegistrationOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      try {
        const response = await fetch('/api/me', { credentials: 'include' });
        const data = await response.json();
        if (!response.ok) throw new Error('Account request failed');
        if (active) {
          setUser(data.user ?? null);
          setRegistrationOpen(data.registrationOpen === true);
        }
      } catch {
        if (active) {
          setPageError('Unable to load your account. Please refresh and try again.');
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    loadUser();
    return () => { active = false; };
  }, []);

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setPageError('Please log in again to continue.');
  }, []);

  function handleLoggedIn(currentUser) {
    setPageError('');
    setUser(currentUser);
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setPageError('');

    try {
      const response = await fetch('/api/logout', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error('Logout failed');
      setUser(null);
    } catch {
      setPageError('Unable to log out. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className={dark ? 'app dark' : 'app light'}>
      <div className="container">
        <header className="app-header">
          <div>
            <h1>DocChat</h1>
            <p>Created by Jeffrey Assi</p>
          </div>

          <button
            type="button"
            className="theme-button"
            aria-pressed={dark}
            onClick={() => setDark(!dark)}
          >
            {dark ? 'Switch to light mode' : 'Switch to dark mode'}
          </button>
        </header>

        {pageError && <p className="error-message page-error" role="alert">{pageError}</p>}

        {checkingSession ? (
          <p role="status">Loading your account...</p>
        ) : user ? (
          <>
            <section className="card welcome-card" aria-labelledby="welcome-heading">
              <span className="account-badge">Signed in</span>
              <h2 id="welcome-heading">Welcome, {user.name}!</h2>
              <p className="account-email">{user.email}</p>
              <button
                type="button"
                className="theme-button"
                disabled={loggingOut}
                onClick={logout}
              >
                {loggingOut ? 'Logging out...' : 'Log out'}
              </button>
            </section>
            <DocumentWorkspace key={user.id} onSessionExpired={handleSessionExpired} />
          </>
        ) : (
          <div className="card-grid">
            <section className="card auth-card" aria-labelledby="register-heading">
              <h2 id="register-heading">Create an account</h2>
              <p>Start your document workspace.</p>
              <RegisterForm onLoggedIn={handleLoggedIn} disabled={!registrationOpen} />
            </section>

            <section className="card auth-card" aria-labelledby="login-heading">
              <h2 id="login-heading">Welcome back</h2>
              <p>Log in to continue.</p>
              <LoginForm onLoggedIn={handleLoggedIn} />
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default App;
