import { useState, useMemo, useEffect, useRef } from 'react';
import { groupSessionsByRecency } from './historyStorage.js';
import {
  Plus,
  X,
  Search,
  MessageSquare,
  Trash2,
  AlertTriangle,
  History,
} from 'lucide-react';

export default function HistoryDrawer({
  isOpen,
  isMobileLayout,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onClearAll,
  onClose,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (isOpen && isMobileLayout) {
      closeBtnRef.current?.focus();
    }
  }, [isOpen, isMobileLayout]);

  const handleClose = () => {
    setConfirmClearAll(false);
    onClose();
  };

  useEffect(() => {
    if (!isOpen || !isMobileLayout) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setConfirmClearAll(false);
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMobileLayout, onClose]);

  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return sessions;
    const q = searchQuery.toLowerCase();
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages?.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, searchQuery]);

  const grouped = groupSessionsByRecency(filteredSessions);

  if (!isOpen) return null;

  return (
    <>
      {isMobileLayout && (
        <div
          className="history-backdrop"
          aria-hidden="true"
          onClick={handleClose}
        />
      )}

      <aside
        id="chat-history-panel"
        className="history-panel"
        role={isMobileLayout ? 'dialog' : undefined}
        aria-modal={isMobileLayout ? 'true' : undefined}
        aria-label="Chat history"
      >
        <div className="history-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <History size={18} style={{ color: 'var(--primary)' }} />
            <h2 className="history-title">Chat History</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
              onClick={() => {
                setConfirmClearAll(false);
                onNewSession();
              }}
              title="Start a new chat"
            >
              <Plus size={14} />
              <span>New</span>
            </button>
            {isMobileLayout && (
              <button
                ref={closeBtnRef}
                type="button"
                className="btn-icon"
                onClick={handleClose}
                aria-label="Close history"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {sessions.length > 0 && (
          <div className="history-search-box">
            <Search size={15} style={{ color: 'var(--text-faint)' }} />
            <input
              type="text"
              className="history-search-input"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        <div className="history-body">
          {sessions.length === 0 ? (
            <p className="history-empty">
              No previous study chats yet. Start asking questions to build your history!
            </p>
          ) : filteredSessions.length === 0 ? (
            <p className="history-empty">
              No conversations matched "{searchQuery}".
            </p>
          ) : (
            grouped.map(([groupLabel, items]) => (
              <section key={groupLabel} aria-label={groupLabel}>
                <h3 className="history-group-label">{groupLabel}</h3>
                <ul className="history-list">
                  {items.map((session) => {
                    const isActive = session.id === activeSessionId;
                    return (
                      <li
                        key={session.id}
                        className={`history-item-row ${isActive ? 'is-active' : ''}`}
                      >
                        <button
                          type="button"
                          className="history-item-btn"
                          aria-current={isActive ? 'true' : undefined}
                          onClick={() => {
                            setConfirmClearAll(false);
                            onSelectSession(session.id);
                          }}
                        >
                          <MessageSquare size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
                          <span>{session.title}</span>
                        </button>
                        <button
                          type="button"
                          className="history-delete-btn"
                          title={`Delete "${session.title}"`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSession(session.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        {sessions.length > 0 && (
          <div className="history-footer">
            {confirmClearAll ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--accent-rose)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <AlertTriangle size={13} /> Delete all chat history?
                </span>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, padding: '0.35rem', fontSize: '0.75rem', borderColor: 'var(--error-border)', color: 'var(--accent-rose)' }}
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearAll();
                    }}
                  >
                    Yes, Clear All
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, padding: '0.35rem', fontSize: '0.75rem' }}
                    onClick={() => setConfirmClearAll(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="history-clear-btn"
                onClick={() => setConfirmClearAll(true)}
              >
                Clear all chats
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
