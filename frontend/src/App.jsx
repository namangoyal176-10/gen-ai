import { useCallback, useEffect, useRef, useState } from 'react';
import EvaluationModal from './EvaluationModal.jsx';
import HistoryDrawer from './HistoryDrawer.jsx';
import MessageContent from './MessageContent.jsx';
import {
  createSessionId,
  deriveSessionTitle,
  loadActiveSessionId,
  loadSessions,
  saveActiveSessionId,
  saveSessions,
} from './historyStorage.js';
import {
  Sparkles,
  BookOpen,
  FileText,
  UploadCloud,
  Send,
  Square,
  Moon,
  Sun,
  Plus,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Zap,
  ShieldCheck,
  Layers,
  Paperclip,
  RotateCcw,
  AlertCircle,
  Menu,
} from 'lucide-react';

const API_BASE = 'http://127.0.0.1:8000';

const STARTER_CATEGORIES = [
  {
    tag: 'Overview',
    prompt: 'Summarize the core concepts and key takeaways from this document.',
  },
  {
    tag: 'Explanation',
    prompt: 'Explain the most complex topic in this document in simple step-by-step terms.',
  },
  {
    tag: 'Deep Dive',
    prompt: 'What specific examples, formulas, or data points are highlighted in this PDF?',
  },
  {
    tag: 'Quiz & Review',
    prompt: 'Generate 5 review questions with answers based strictly on this document.',
  },
];

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      className="msg-action-btn"
      onClick={handleCopy}
      aria-label={copied ? 'Response copied' : 'Copy response'}
    >
      {copied ? (
        <>
          <Check size={12} style={{ color: 'var(--accent-emerald)' }} /> Copied
        </>
      ) : (
        <>
          <Copy size={12} /> Copy
        </>
      )}
    </button>
  );
}

function SourcesDisclosure({ sources }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!sources || sources.length === 0) return null;

  const uniquePages = [...new Set(sources.map((src) => src.page))].sort((a, b) => a - b);
  const pageSummary =
    uniquePages.length === 1
      ? `Page ${uniquePages[0]}`
      : `Pages ${uniquePages.join(', ')}`;

  return (
    <div className="sources-box">
      <button
        type="button"
        className="sources-toggle"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
      >
        <div className="sources-toggle-left">
          <BookOpen size={14} style={{ color: 'var(--primary)' }} />
          <span>
            Retrieved Sources &middot; <strong>{pageSummary}</strong> ({sources.length} passages)
          </span>
        </div>
        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {isOpen && (
        <div className="sources-content">
          {sources.map((src, index) => (
            <div key={src.id || `${src.page}-${index}`} className="source-item">
              <div className="source-item-meta">
                <span className="source-page-badge">Page {src.page}</span>
                {typeof src.score === 'number' && (
                  <span className="source-score" title="MS-MARCO Cross-Encoder Logit Score">
                    Rerank Score: {src.score > 0 ? `+${src.score}` : src.score}
                  </span>
                )}
              </div>
              <p className="source-excerpt">&ldquo;{src.excerpt}&rdquo;</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getInitialState() {
  const storedSessions = loadSessions();
  const storedActiveId = loadActiveSessionId();
  const matched = storedSessions.find((s) => s.id === storedActiveId);

  if (matched) {
    return {
      sessions: storedSessions,
      activeSessionId: matched.id,
      messages: matched.messages,
    };
  }

  return {
    sessions: storedSessions,
    activeSessionId: createSessionId(),
    messages: [],
  };
}

export default function App() {
  const [initialState] = useState(getInitialState);
  const [sessions, setSessions] = useState(initialState.sessions);
  const [activeSessionId, setActiveSessionId] = useState(initialState.activeSessionId);
  const [messages, setMessages] = useState(initialState.messages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Document state
  const [documentInfo, setDocumentInfo] = useState(null);
  const [hasSamplePdf, setHasSamplePdf] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [docError, setDocError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);

  // UI Drawer / Modal states
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isEvalOpen, setIsEvalOpen] = useState(false);
  const [isMobileLayout, setIsMobileLayout] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 899px)').matches : false
  );

  // Theme state: dark / light
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ai-tutor.theme');
      if (saved) return saved;
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return 'dark';
  });

  const formRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const workspaceRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Sync theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('ai-tutor.theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)');
    const handleChange = (e) => setIsMobileLayout(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId]);

  // Check backend & fetch document metadata
  const checkBackend = useCallback(() => {
    fetch(`${API_BASE}/documents`)
      .then((res) => {
        if (res.ok) {
          setBackendOnline(true);
          return res.json();
        }
        setBackendOnline(false);
        return null;
      })
      .then((data) => {
        if (data) {
          setDocumentInfo(data.document || null);
          setHasSamplePdf(Boolean(data.has_sample_pdf));
        }
      })
      .catch(() => {
        setBackendOnline(false);
      });
  }, []);

  useEffect(() => {
    checkBackend();
    const interval = setInterval(checkBackend, 15000);
    return () => clearInterval(interval);
  }, [checkBackend]);

  useEffect(() => {
    if (messages.length === 0 && !isLoading) return;
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, [messages, isLoading]);

  const upsertSession = useCallback((sessionId, sessionMessages) => {
    const persistedMessages = sessionMessages
      .filter((msg) => !msg.isError)
      .map(({ id, sender, text, sources }) => ({
        id,
        sender,
        text,
        ...(sources && sources.length > 0 ? { sources } : {}),
      }));

    if (persistedMessages.length === 0) return;

    setSessions((prev) => {
      const updatedSession = {
        id: sessionId,
        title: deriveSessionTitle(persistedMessages),
        updatedAt: Date.now(),
        messages: persistedMessages,
      };
      const remaining = prev.filter((item) => item.id !== sessionId);
      return [updatedSession, ...remaining];
    });
  }, []);

  const abortInFlight = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  };

  const handleUploadFile = async (file) => {
    if (!file || isUploading) return;
    setDocError('');

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setDocError('Please select a valid PDF file (.pdf).');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    setIsUploading(true);

    try {
      const response = await fetch(`${API_BASE}/documents/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Could not index the selected PDF.');
      }
      setDocumentInfo(data.document || null);
      setBackendOnline(true);
      inputRef.current?.focus();
    } catch (error) {
      const message =
        error.message === 'Failed to fetch'
          ? 'Could not connect to the backend on port 8000.'
          : error.message;
      setDocError(message);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleIndexSample = async () => {
    if (isUploading) return;
    setDocError('');
    setIsUploading(true);

    try {
      const response = await fetch(`${API_BASE}/documents/index-sample`, {
        method: 'POST',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Could not index sample.pdf.');
      }
      setDocumentInfo(data.document || null);
      setBackendOnline(true);
      inputRef.current?.focus();
    } catch (error) {
      setDocError(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveDocument = async () => {
    if (isUploading) return;
    setDocError('');
    setIsUploading(true);

    try {
      const response = await fetch(`${API_BASE}/documents`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Could not remove the active document.');
      }
      const data = await response.json();
      setDocumentInfo(data.document || null);
      setHasSamplePdf(Boolean(data.has_sample_pdf));
    } catch (error) {
      setDocError(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const sendMessage = async (
    rawText,
    baseMessages = messages,
    targetSessionId = activeSessionId
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading || isUploading) return;

    const history = baseMessages
      .filter((msg) => !msg.isError)
      .map(({ sender, text }) => ({ sender, text }));

    const userMessage = { id: createSessionId(), sender: 'user', text: trimmed };
    const nextMessages = [...baseMessages, userMessage];

    setMessages(nextMessages);
    upsertSession(targetSessionId, nextMessages);
    setInput('');
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, history }),
        signal: controller.signal,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Something went wrong on the server.');
      }

      if (data.document) {
        setDocumentInfo(data.document);
      }
      setBackendOnline(true);

      const aiMessage = {
        id: createSessionId(),
        sender: 'ai',
        text: data.reply,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
      const completedMessages = [...nextMessages, aiMessage];
      setMessages(completedMessages);
      upsertSession(targetSessionId, completedMessages);
    } catch (error) {
      if (error.name === 'AbortError') {
        return;
      }

      const errorText =
        error.message === 'Failed to fetch'
          ? 'Could not connect to the backend. Make sure the FastAPI server is running on port 8000.'
          : error.message;

      const errorMessage = {
        id: createSessionId(),
        sender: 'ai',
        text: errorText,
        isError: true,
        failedPrompt: trimmed,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.isComposing || e.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  };

  const handleRetry = (errorId, failedPrompt) => {
    if (isLoading || !failedPrompt) return;
    const errorIndex = messages.findIndex((msg) => msg.id === errorId);
    const trimmedBase =
      errorIndex > 0 && messages[errorIndex - 1]?.sender === 'user'
        ? messages.slice(0, errorIndex - 1)
        : messages.filter((msg) => msg.id !== errorId);
    sendMessage(failedPrompt, trimmedBase, activeSessionId);
  };

  const handleNewSession = () => {
    abortInFlight();
    const freshId = createSessionId();
    setActiveSessionId(freshId);
    setMessages([]);
    setInput('');
    if (isMobileLayout) {
      setIsHistoryOpen(false);
    }
    inputRef.current?.focus();
  };

  const handleSelectSession = (sessionId) => {
    if (sessionId === activeSessionId) {
      if (isMobileLayout) setIsHistoryOpen(false);
      return;
    }
    const target = sessions.find((s) => s.id === sessionId);
    if (!target) return;

    abortInFlight();
    setActiveSessionId(target.id);
    setMessages(target.messages);
    setInput('');
    if (isMobileLayout) {
      setIsHistoryOpen(false);
    }
  };

  const handleDeleteSession = (sessionId) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (sessionId === activeSessionId) {
      abortInFlight();
      setActiveSessionId(createSessionId());
      setMessages([]);
      setInput('');
    }
  };

  const handleClearAllHistory = () => {
    abortInFlight();
    setSessions([]);
    setActiveSessionId(createSessionId());
    setMessages([]);
    setInput('');
    if (isMobileLayout) {
      setIsHistoryOpen(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) {
      handleUploadFile(dropped);
    }
  };

  const hasMessages = messages.length > 0;

  return (
    <div className="app-layout">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="visually-hidden"
        onChange={(e) => handleUploadFile(e.target.files?.[0])}
        disabled={isUploading}
      />

      {/* History Sidebar */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        isMobileLayout={isMobileLayout}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        onClearAll={handleClearAllHistory}
        onClose={() => setIsHistoryOpen(false)}
      />

      {/* Main App Shell */}
      <div ref={workspaceRef} className="app-shell">
        {/* Top Navbar */}
        <header className="topbar">
          <div className="topbar-inner">
            <div className="topbar-left">
              <button
                type="button"
                className="btn-icon"
                onClick={() => setIsHistoryOpen((prev) => !prev)}
                title="Toggle Chat History"
                aria-label="Toggle Chat History"
              >
                <Menu size={18} />
              </button>

              <div className="brand-wrapper">
                <div className="brand-icon-box">
                  <Sparkles size={18} />
                </div>
                <div className="brand-text">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="brand-title">DocuMind</span>
                    <span className="brand-badge">RAG Tutor</span>
                  </div>
                </div>
              </div>

              {/* Status Indicator */}
              <div
                className={`connection-badge ${backendOnline ? 'is-online' : 'is-offline'}`}
                title={backendOnline ? 'FastAPI Backend Online' : 'FastAPI Backend Offline'}
              >
                <span className="connection-dot" />
                <span>{backendOnline ? 'API Active' : 'Offline'}</span>
              </div>
            </div>

            {/* Active Document Indicator in Center */}
            <div className="topbar-center">
              {documentInfo ? (
                <div className="header-doc-pill" title={documentInfo.filename}>
                  <FileText size={14} style={{ color: 'var(--primary)' }} />
                  <span className="header-doc-name">{documentInfo.filename}</span>
                  <span className="header-doc-tag">
                    {documentInfo.page_count ? `${documentInfo.page_count}p` : ''}
                    {documentInfo.chunk_count ? ` · ${documentInfo.chunk_count} chunks` : ''}
                  </span>
                </div>
              ) : (
                <div
                  className="header-doc-pill"
                  style={{ opacity: 0.75, cursor: 'pointer' }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud size={14} />
                  <span>No PDF active &middot; Click to upload</span>
                </div>
              )}
            </div>

            {/* Right Topbar Actions */}
            <div className="topbar-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsEvalOpen(true)}
                disabled={!documentInfo || isUploading}
                title="Evaluate Hit Rate@K Retrieval"
              >
                <Layers size={15} />
                <span>Evaluate</span>
              </button>

              <button
                type="button"
                className="btn-icon"
                onClick={toggleTheme}
                title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleNewSession}
                disabled={!hasMessages && !isLoading}
                title="Start a new chat session"
              >
                <Plus size={15} />
                <span>New Chat</span>
              </button>
            </div>
          </div>

          {/* Document Ribbon / Quick Action Strip */}
          {documentInfo && (
            <div className="doc-banner">
              <div className="doc-banner-inner">
                <div className="doc-banner-info">
                  <span className="doc-badge-pill">
                    <FileText size={12} /> Active PDF
                  </span>
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                    {documentInfo.filename}
                  </span>
                  <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem' }}>
                    ({documentInfo.page_count || '?'} pages &bull; {documentInfo.chunk_count || '?'} chunks indexed)
                  </span>
                </div>

                <div className="doc-banner-actions">
                  <button
                    type="button"
                    className="banner-action-link"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                  >
                    Replace PDF
                  </button>
                  <button
                    type="button"
                    className="banner-action-link danger"
                    onClick={handleRemoveDocument}
                    disabled={isUploading}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          )}

          {docError && (
            <div className="error-banner" role="alert">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={15} />
                <span>{docError}</span>
              </div>
              <button type="button" onClick={() => setDocError('')}>
                Dismiss
              </button>
            </div>
          )}
        </header>

        {/* Chat Scroll Viewport */}
        <main className="thread-viewport" aria-label="Study conversation">
          <div className="thread-column">
            {!hasMessages ? (
              !documentInfo ? (
                /* Empty state: No Document Uploaded */
                <section className="empty-state">
                  <div className="hero-pill">
                    <Zap size={13} />
                    <span>Cross-Encoder Reranked &bull; Zero Hallucination</span>
                  </div>

                  <h1 className="hero-title">Grounded AI PDF Study Tutor</h1>
                  <p className="hero-subtitle">
                    Upload any textbook, lecture slides, or technical report. Ask questions and
                    receive accurate, clear explanations with exact source page citations.
                  </p>

                  <div
                    className={`dropzone ${isDraggingFile ? 'is-dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <div className="dropzone-icon-box">
                      <UploadCloud size={28} />
                    </div>
                    <div className="dropzone-title">
                      {isUploading ? 'Indexing PDF embeddings...' : 'Click to upload or drag & drop a PDF'}
                    </div>
                    <div className="dropzone-note">
                      Supports research papers, textbooks, and notes up to 25 MB
                    </div>

                    <div className="dropzone-buttons" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                      >
                        <FileText size={14} /> Choose PDF File
                      </button>
                      {hasSamplePdf && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={handleIndexSample}
                          disabled={isUploading}
                        >
                          Use sample.pdf
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3 Core Value Props */}
                  <div className="features-grid">
                    <div className="feature-card">
                      <div className="feature-icon-wrap">
                        <Zap size={16} />
                      </div>
                      <h3>MS-MARCO Reranking</h3>
                      <p>
                        Dual-stage neural retrieval pairs ChromaDB vectors with Cross-Encoder reranking
                        for top-tier precision.
                      </p>
                    </div>

                    <div className="feature-card">
                      <div className="feature-icon-wrap">
                        <ShieldCheck size={16} />
                      </div>
                      <h3>Strict Grounding</h3>
                      <p>
                        Zero hallucinations. The tutor strictly relies on verified context from your
                        uploaded pages.
                      </p>
                    </div>

                    <div className="feature-card">
                      <div className="feature-icon-wrap">
                        <BookOpen size={16} />
                      </div>
                      <h3>Interactive Citations</h3>
                      <p>
                        Every answer quotes verbatim excerpts and highlights the exact page numbers
                        it referenced.
                      </p>
                    </div>
                  </div>
                </section>
              ) : (
                /* Empty state: Document is ready, suggest questions */
                <section className="empty-state">
                  <div className="doc-ready-card">
                    <div className="doc-ready-left">
                      <div className="doc-file-icon">
                        <FileText size={24} />
                      </div>
                      <div>
                        <div className="doc-ready-title">{documentInfo.filename}</div>
                        <div className="doc-ready-meta">
                          {documentInfo.page_count} Pages &bull; {documentInfo.chunk_count} Semantic Chunks Ready
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Change PDF
                    </button>
                  </div>

                  <div style={{ textAlign: 'left', width: '100%', maxWidth: '44rem', marginBottom: '0.75rem' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                      Suggested study prompts:
                    </span>
                  </div>

                  <div className="starters-grid">
                    {STARTER_CATEGORIES.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        className="starter-btn"
                        onClick={() => sendMessage(item.prompt, [], activeSessionId)}
                        disabled={isLoading || isUploading}
                      >
                        <div className="starter-btn-inner">
                          <span className="starter-tag">{item.tag}</span>
                          <span className="starter-prompt">{item.prompt}</span>
                        </div>
                        <span className="starter-arrow">&rarr;</span>
                      </button>
                    ))}
                  </div>
                </section>
              )
            ) : (
              /* Message Thread */
              <div className="messages-list" role="log" aria-live="polite">
                {messages.map((msg) =>
                  msg.sender === 'user' ? (
                    <article key={msg.id} className="turn turn-user">
                      <div className="turn-user-inner">
                        <div className="avatar avatar-user">
                          <span>You</span>
                        </div>
                        <div className="user-bubble">
                          <p>{msg.text}</p>
                        </div>
                      </div>
                    </article>
                  ) : (
                    <article key={msg.id} className="turn turn-ai">
                      <div className="turn-ai-inner">
                        <div className="avatar avatar-ai">
                          <Sparkles size={16} />
                        </div>
                        <div className="ai-content-box">
                          <div className="ai-header">
                            <span className="ai-role-title">
                              {msg.isError ? 'Connection Issue' : 'DocuMind Tutor'}
                            </span>
                            {!msg.isError && <CopyButton text={msg.text} />}
                          </div>

                          {msg.isError ? (
                            <div
                              style={{
                                padding: '1rem',
                                borderRadius: '0.75rem',
                                background: 'var(--error-bg)',
                                border: '1px solid var(--error-border)',
                                color: 'var(--error-text)',
                                fontSize: '0.875rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.65rem',
                              }}
                            >
                              <p>{msg.text}</p>
                              {msg.failedPrompt && (
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{
                                    width: 'fit-content',
                                    borderColor: 'var(--error-border)',
                                    color: 'var(--error-text)',
                                  }}
                                  onClick={() => handleRetry(msg.id, msg.failedPrompt)}
                                  disabled={isLoading}
                                >
                                  <RotateCcw size={13} /> Try Again
                                </button>
                              )}
                            </div>
                          ) : (
                            <>
                              <MessageContent text={msg.text} />
                              <SourcesDisclosure sources={msg.sources} />
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                )}

                {/* Animated Thinking Indicator */}
                {isLoading && (
                  <div className="turn turn-ai">
                    <div className="turn-ai-inner">
                      <div className="avatar avatar-ai">
                        <Sparkles size={16} />
                      </div>
                      <div className="thinking-box">
                        <div className="thinking-dots">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="thinking-text">
                          Retrieving chunks &bull; Reranking with Cross-Encoder &bull; Synthesizing answer...
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} style={{ height: '1px' }} />
              </div>
            )}
          </div>
        </main>

        {/* Floating Composer Island */}
        <footer className="composer-dock">
          <div className="composer-column">
            <form ref={formRef} className="composer-shell" onSubmit={handleSubmit}>
              <button
                type="button"
                className="composer-attach-btn"
                onClick={() => fileInputRef.current?.click()}
                title={documentInfo ? `Current PDF: ${documentInfo.filename} (Click to replace)` : 'Upload PDF'}
                disabled={isUploading}
              >
                <Paperclip size={18} />
              </button>

              <textarea
                ref={inputRef}
                rows={1}
                className="composer-textarea"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  documentInfo
                    ? `Ask about ${documentInfo.filename}...`
                    : 'Upload a PDF to begin asking questions...'
                }
                disabled={isLoading || isUploading}
              />

              <div className="composer-actions-right">
                {isLoading ? (
                  <button
                    type="button"
                    className="composer-stop-btn"
                    onClick={abortInFlight}
                    title="Stop generation"
                  >
                    <Square size={14} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="composer-send-btn"
                    disabled={isLoading || isUploading || !input.trim()}
                    title="Send message"
                  >
                    <Send size={15} />
                  </button>
                )}
              </div>
            </form>

            <div className="composer-hint">
              {documentInfo ? (
                <span>
                  Grounded in <strong>{documentInfo.filename}</strong> &middot; <kbd>Enter</kbd> to send &middot; <kbd>Shift+Enter</kbd> for new line
                </span>
              ) : (
                <span>
                  Upload a PDF document above to enable grounded RAG answering.
                </span>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* RAG Evaluation Modal */}
      <EvaluationModal
        isOpen={isEvalOpen}
        onClose={() => setIsEvalOpen(false)}
        apiBase={API_BASE}
        documentInfo={documentInfo}
      />
    </div>
  );
}
