import { useState } from 'react';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function Uploader({ onUploaded, onSessionExpired, disabled = false }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  function chooseFile(event) {
    setFile(event.target.files?.[0] ?? null);
    setError('');
    setStatus('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || disabled) return;
    const formElement = event.currentTarget;

    setError('');
    setStatus('');
    if (!file) {
      setError('Choose a document first.');
      return;
    }
    if (!/\.(pdf|txt|md)$/i.test(file.name)) {
      setError('Choose a PDF, TXT or Markdown file.');
      return;
    }
    if (!file.size) {
      setError('This file is empty. Choose a document containing text.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('The file is too large. Maximum size is 5 MB.');
      return;
    }

    setBusy(true);
    setStatus('Reading and saving your document...');

    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/upload', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        setStatus('');
        setError(typeof data.error === 'string' ? data.error : 'Unable to upload this document.');
        return;
      }
      if (!Number.isInteger(data.id) || typeof data.title !== 'string' || !Number.isInteger(data.chars)) {
        throw new Error('Unexpected upload response');
      }

      setStatus('Saved "' + data.title + '" (' + data.chars.toLocaleString() + ' characters).');
      setFile(null);
      formElement.reset();
      onUploaded(data);
    } catch {
      setStatus('');
      setError('Unable to upload right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card upload-card" aria-labelledby="upload-heading">
      <h2 id="upload-heading">Upload a document</h2>
      <p id="upload-help">PDF, TXT or Markdown. Maximum file size: 5 MB.</p>

      <form className="upload-form" onSubmit={handleSubmit} aria-busy={busy}>
        <label htmlFor="document-file">Choose a file</label>
        <input
          id="document-file"
          name="file"
          type="file"
          accept=".pdf,.txt,.md"
          aria-describedby="upload-help"
          disabled={busy || disabled}
          onChange={chooseFile}
          required
        />
        <button className="primary-button" type="submit" disabled={busy || disabled || !file}>
          {busy ? 'Uploading...' : 'Upload document'}
        </button>
        {status && <p role="status">{status}</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
      </form>
    </section>
  );
}

export default Uploader;
