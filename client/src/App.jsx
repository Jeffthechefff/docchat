import { useEffect, useState } from 'react';
import ProjectCard from './components/ProjectCard.jsx';

function App() {
  const [dark, setDark] = useState(false);
  const [serverMessage, setServerMessage] = useState(
    'Connecting to server...'
  );

  useEffect(() => {
    let active = true;

    fetch('/api/health')
      .then((response) => {
        if (!response.ok) {
          throw new Error('Server request failed');
        }

        return response.json();
      })
      .then((data) => {
        if (active) {
          setServerMessage(data.message);
        }
      })
      .catch(() => {
        if (active) {
          setServerMessage('Unable to connect to the server.');
        }
      });

    return () => {
      active = false;
    };
  }, []);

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

        <p role="status">{serverMessage}</p>

        <section className="card-grid" aria-label="DocChat features">
          <ProjectCard
            title="Upload documents"
            description="Bring your PDF chapters or text notes."
          />

          <ProjectCard
            title="Ask questions"
            description="Get answers based on your uploaded material."
          />
        </section>
      </div>
    </main>
  );
}

export default App;