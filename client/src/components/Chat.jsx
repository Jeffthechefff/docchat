import { useEffect, useRef, useState } from 'react';

function Chat({ documentId, documentTitle, onSessionExpired }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);
  const [historyReload, setHistoryReload] = useState(0);
  const [hasEarlier, setHasEarlier] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(false);
  const log = useRef(null);

  // The parent keys Chat by document ID, isolating each document's state.
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      try {
        const response = await fetch('/api/history?documentId=' + documentId, { credentials: 'include' });
        if (!active) return;
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.history)) throw new Error('History request failed');
        if (!active) return;
        setMessages(data.history);
        setHasEarlier(Boolean(data.hasEarlier));
      } catch {
        if (active) setHistoryError('Unable to load this conversation. Please try again.');
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    loadHistory();
    return () => { active = false; };
  }, [documentId, historyReload, onSessionExpired]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, sending]);

  function retryHistory() {
    setHistoryError('');
    setLoadingHistory(true);
    setHistoryReload((value) => value + 1);
  }

  async function send(event) {
    event.preventDefault();
    const question = input.trim();
    if (busy.current || loadingHistory || historyError) return;
    if (!question || question.length > 2000) {
      setSendError('Enter a question between 1 and 2,000 characters.');
      return;
    }
    busy.current = true;
    setSending(true);
    setSendError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ documentId, message: question }),
      });
      if (!mounted.current) return;
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await response.json();
      if (!mounted.current) return;
      if (!response.ok || typeof data.reply !== 'string' || !data.reply.trim()) {
        setSendError(data.error || 'Unable to answer right now. Please try again.');
        return;
      }
      setMessages((current) => [...current,
        { role: 'user', text: question },
        { role: 'bot', text: data.reply },
      ]);
      setInput('');
    } catch {
      if (mounted.current) {
        setSendError('Connection lost. Your question is still in the box. Refresh to check saved history before sending it again.');
      }
    } finally {
      busy.current = false;
      if (mounted.current) setSending(false);
    }
  }

  return (
    <section className="document-chat" aria-labelledby="chat-heading">
      <h3 id="chat-heading">Ask about this document</h3>
      <p className="chat-document">Chatting about: <strong>{documentTitle}</strong></p>

      {loadingHistory ? <p role="status">Loading conversation...</p> : historyError ? (
        <div className="workspace-notice">
          <p className="error-message" role="alert">{historyError}</p>
          <button type="button" className="theme-button" onClick={retryHistory}>Retry conversation</button>
        </div>
      ) : (
        <>
          {hasEarlier && <p className="chat-help">Showing your latest 100 saved messages.</p>}
          <div className="chat-log" ref={log} role="log" aria-label="Conversation" aria-live="polite" tabIndex={0}>
            {messages.length === 0 && <p className="chat-empty">Ask for a summary, an explanation, or a fact from this document.</p>}
            {messages.map((message, index) => (
              <div key={message.id ?? 'new-' + index} className={'chat-message ' + (message.role === 'user' ? 'chat-user' : 'chat-assistant')}>
                <strong>{message.role === 'user' ? 'You' : 'DocChat'}</strong>
                <p>{message.text}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <form className="chat-form" onSubmit={send} aria-busy={sending}>
        <label htmlFor="chat-question">Your question</label>
        <textarea
          id="chat-question"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="What does this document say about...?"
          rows={3}
          maxLength={2000}
          required
          disabled={sending || loadingHistory || Boolean(historyError)}
          aria-describedby="chat-help"
        />
        <small id="chat-help" className="chat-help">Up to 2,000 characters. Answers and questions are saved to this document.</small>
        <button className="primary-button" type="submit" disabled={sending || loadingHistory || Boolean(historyError) || !input.trim()}>
          {sending ? 'Answering...' : 'Ask DocChat'}
        </button>
        {sending && <p role="status">Reading your document and preparing an answer...</p>}
        {sendError && <p className="error-message" role="alert">{sendError}</p>}
      </form>

      <p className="chat-disclaimer">
        AI answers may be inaccurate. Check them against your original document.
        Your document and recent conversation are sent to Cloudflare Workers AI to generate answers.
        Documents and chat history are saved to your account in our hosted database.
        Use only material you have permission to share, and avoid sensitive information.
      </p>
    </section>
  );
}

export default Chat;
