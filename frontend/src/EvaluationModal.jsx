import { useEffect, useRef, useState } from 'react';
import {
  X,
  Target,
  Play,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  BarChart2,
} from 'lucide-react';

const DEFAULT_ROWS = [
  { id: 'eval-1', question: '', relevant_text: '' },
];

export default function EvaluationModal({ isOpen, onClose, apiBase, documentInfo }) {
  const [rows, setRows] = useState(DEFAULT_ROWS);
  const [k, setK] = useState(5);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleCloseEvent = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const handleRowChange = (id, field, value) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      { id: `eval-${Date.now()}-${prev.length}`, question: '', relevant_text: '' },
    ]);
  };

  const handleRemoveRow = (id) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
  };

  const handleRun = async (e) => {
    e.preventDefault();
    if (isRunning) return;

    const validItems = rows
      .map((row) => ({
        question: row.question.trim(),
        relevant_text: row.relevant_text.trim(),
      }))
      .filter((row) => row.question && row.relevant_text);

    if (validItems.length === 0) {
      setError('Add at least one question and an expected phrase from your PDF.');
      return;
    }

    setError('');
    setIsRunning(true);

    try {
      const response = await fetch(`${apiBase}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ k: Number(k), items: validItems }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Evaluation failed.');
      }
      setReport(data);
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Could not connect to the backend on port 8000.'
          : err.message
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="eval-dialog"
      aria-labelledby="eval-dialog-title"
      onClose={handleCloseEvent}
    >
      <div className="eval-shell">
        <div className="eval-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '2.25rem',
                height: '2.25rem',
                borderRadius: '0.6rem',
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Target size={18} />
            </div>
            <div>
              <h2 id="eval-dialog-title" className="eval-title">
                RAG Retrieval Evaluation
              </h2>
              <p className="eval-subtitle">
                Measure Hit Rate@{k} against{' '}
                <strong>{documentInfo ? documentInfo.filename : 'the active PDF'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close evaluation dialog"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleRun} className="eval-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              Evaluate if top-K retrieval returns chunks containing the expected target phrase.
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="eval-k-select" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Top K:
              </label>
              <select
                id="eval-k-select"
                className="eval-input"
                style={{ padding: '0.35rem 0.65rem' }}
                value={k}
                onChange={(e) => setK(Number(e.target.value))}
                disabled={isRunning}
              >
                <option value={3}>K = 3</option>
                <option value={5}>K = 5</option>
                <option value={10}>K = 10</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {rows.map((row, idx) => (
              <div key={row.id} className="eval-row-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}>
                    Test Case #{idx + 1}
                  </span>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.id)}
                      disabled={isRunning}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-faint)',
                        cursor: 'pointer',
                        padding: '0.2rem',
                      }}
                      title="Remove test case"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <div className="eval-field-group">
                  <label htmlFor={`${row.id}-q`} className="eval-label">
                    Question / Query:
                  </label>
                  <input
                    id={`${row.id}-q`}
                    type="text"
                    className="eval-input"
                    value={row.question}
                    onChange={(e) => handleRowChange(row.id, 'question', e.target.value)}
                    placeholder="e.g., What is the main finding in section 2?"
                    disabled={isRunning}
                  />
                </div>

                <div className="eval-field-group">
                  <label htmlFor={`${row.id}-p`} className="eval-label">
                    Expected Phrase in Document:
                  </label>
                  <input
                    id={`${row.id}-p`}
                    type="text"
                    className="eval-input"
                    value={row.relevant_text}
                    onChange={(e) => handleRowChange(row.id, 'relevant_text', e.target.value)}
                    placeholder="e.g., key phrase or exact terminology in relevant chunk"
                    disabled={isRunning}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleAddRow}
              disabled={isRunning}
            >
              <Plus size={14} /> Add Test Case
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isRunning || !documentInfo}
            >
              <Play size={14} />
              {isRunning ? 'Evaluating...' : `Run Hit Rate@${k}`}
            </button>
          </div>

          {error && (
            <div
              style={{
                padding: '0.75rem',
                borderRadius: '0.5rem',
                background: 'var(--error-bg)',
                color: 'var(--error-text)',
                fontSize: '0.825rem',
                border: '1px solid var(--error-border)',
              }}
            >
              {error}
            </div>
          )}

          {report && (
            <div className="eval-summary-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                    Hit Rate@{report.k}: {(report.score * 100).toFixed(1)}%
                  </span>
                </div>
                <span style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
                  {report.hits} of {report.total} queries matched
                </span>
              </div>

              <div className="eval-meter-bar">
                <div
                  className="eval-meter-fill"
                  style={{ width: `${Math.round(report.score * 100)}%` }}
                />
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="eval-table">
                  <thead>
                    <tr>
                      <th>Question</th>
                      <th>Expected Phrase</th>
                      <th>Result</th>
                      <th>Matched Pages</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.results.map((item, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 500, color: 'var(--text-main)' }}>{item.question}</td>
                        <td>{item.relevant_text}</td>
                        <td>
                          {item.found ? (
                            <span className="eval-pill-hit">
                              <CheckCircle2 size={11} style={{ marginRight: '3px' }} /> Hit
                            </span>
                          ) : (
                            <span className="eval-pill-miss">
                              <XCircle size={11} style={{ marginRight: '3px' }} /> Miss
                            </span>
                          )}
                        </td>
                        <td>
                          {item.matched_pages.length > 0
                            ? item.matched_pages.map((p) => `Page ${p}`).join(', ')
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </form>
      </div>
    </dialog>
  );
}
