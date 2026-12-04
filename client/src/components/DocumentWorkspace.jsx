import { useEffect, useState } from 'react';
import Uploader from './Uploader.jsx';
import Chat from './Chat.jsx';

function DocumentWorkspace({ onSessionExpired }) {
  const [documents, setDocuments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');
  const [documentError, setDocumentError] = useState('');
  const [listReload, setListReload] = useState(0);
  const [documentReload, setDocumentReload] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadDocuments() {
      try {
        const response = await fetch('/api/documents', { credentials: 'include' });
        if (!active) return;
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.documents)) throw new Error('Document list failed');
        if (!active) return;

        setDocuments(data.documents);
        setSelectedId((current) => data.documents.some((item) => item.id === current)
          ? current : data.documents[0]?.id ?? null);
      } catch {
        if (active) setListError('Unable to load your documents. Please try again.');
      } finally {
        if (active) setLoadingList(false);
      }
    }

    loadDocuments();
    return () => { active = false; };
  }, [onSessionExpired, listReload]);

  useEffect(() => {
    if (selectedId === null) return;
    let active = true;

    async function loadDocument() {
      try {
        const response = await fetch('/api/documents/' + selectedId, { credentials: 'include' });
        if (!active) return;
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        const data = await response.json();
        if (!response.ok || !data.document || typeof data.document.content !== 'string') {
          throw new Error('Document request failed');
        }
        if (active) setSelectedDocument(data.document);
      } catch {
        if (active) setDocumentError('Unable to open this document. Please try again.');
      }
    }

    loadDocument();
    return () => { active = false; };
  }, [selectedId, documentReload, onSessionExpired]);

  function handleUploaded(document) {
    setDocuments((current) => [document, ...current.filter((item) => item.id !== document.id)]);
    setDocumentError('');
    setSelectedId(document.id);
  }

  function selectDocument(id) {
    if (id === selectedId) return;
    setDocumentError('');
    setSelectedId(id);
  }

  function retryList() {
    setListError('');
    setLoadingList(true);
    setListReload((value) => value + 1);
  }

  function retryDocument() {
    setDocumentError('');
    setSelectedDocument(null);
    setDocumentReload((value) => value + 1);
  }

  const currentDocument = selectedDocument?.id === selectedId ? selectedDocument : null;
  const loadingDocument = selectedId !== null && !currentDocument && !documentError;

  return (
    <div className="document-workspace">
      <Uploader
        disabled={loadingList || Boolean(listError)}
        onUploaded={handleUploaded}
        onSessionExpired={onSessionExpired}
      />

      <div className="workspace-columns">
        <section className="card" aria-labelledby="documents-heading">
          <h2 id="documents-heading">Your documents</h2>
          {loadingList && <p role="status">Loading your documents...</p>}
          {listError && (
            <div className="workspace-notice">
              <p className="error-message" role="alert">{listError}</p>
              <button type="button" className="theme-button" onClick={retryList}>Try again</button>
            </div>
          )}
          {!loadingList && !listError && documents.length === 0 && (
            <p>No documents yet. Upload your first file above.</p>
          )}

          <ul className="document-list">
            {documents.map((document) => (
              <li key={document.id}>
                <button
                  type="button"
                  className={document.id === selectedId ? 'document-button active' : 'document-button'}
                  aria-pressed={document.id === selectedId}
                  aria-label={'Open ' + document.title}
                  onClick={() => selectDocument(document.id)}
                >
                  <strong>{document.title}</strong>
                  <small>{new Date(document.createdAt).toLocaleDateString()}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card document-detail" aria-labelledby="document-detail-heading">
          <h2 id="document-detail-heading">Selected document</h2>
          {loadingDocument ? (
            <p role="status">Loading document text...</p>
          ) : documentError ? (
            <div className="workspace-notice">
              <p className="error-message" role="alert">{documentError}</p>
              <button type="button" className="theme-button" onClick={retryDocument}>Try again</button>
            </div>
          ) : currentDocument ? (
            <>
              <h3>{currentDocument.title}</h3>
              <p>{currentDocument.chars.toLocaleString()} characters saved to your account.</p>
              <details className="text-preview" key={currentDocument.id}>
                <summary>View extracted text</summary>
                <pre>{currentDocument.content}</pre>
              </details>
              <Chat
                key={'chat-' + currentDocument.id}
                documentId={currentDocument.id}
                documentTitle={currentDocument.title}
                onSessionExpired={onSessionExpired}
              />
            </>
          ) : (
            <p>Upload a document or select one from your list to view its text.</p>
          )}
        </section>
      </div>
    </div>
  );
}

export default DocumentWorkspace;
