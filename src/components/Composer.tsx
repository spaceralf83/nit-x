import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertTriangle, Send } from 'lucide-react';
import type { Account, CreateStatusPayload, Status, StatusVisibility } from '../types/mastodon';
import { getDisplayName } from '../utils/format';

interface ComposerProps {
  currentUser: Account;
  maxCharacters?: number;
  replyTo?: Status | null;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  onSubmit: (payload: CreateStatusPayload) => Promise<void>;
}

const VISIBILITY_LABELS: Record<StatusVisibility, string> = {
  public: 'Öffentlich',
  unlisted: 'Nicht gelistet',
  private: 'Nur Follower',
  direct: 'Direkt',
};

export function Composer({
  currentUser,
  maxCharacters = 500,
  replyTo,
  placeholder = 'Was passiert gerade?',
  submitLabel = 'Posten',
  autoFocus = false,
  onSubmit,
}: ComposerProps) {
  const initialMention =
    replyTo && replyTo.account.id !== currentUser.id ? `@${replyTo.account.acct} ` : '';

  const [text, setText] = useState(initialMention);
  const [showCw, setShowCw] = useState(Boolean(replyTo?.spoiler_text));
  const [spoilerText, setSpoilerText] = useState(replyTo?.spoiler_text || '');
  const [visibility, setVisibility] = useState<StatusVisibility>(
    replyTo?.visibility || 'public',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalLength = text.length + (showCw ? spoilerText.length : 0);
  const remaining = maxCharacters - totalLength;
  const isOver = remaining < 0;
  const isEmpty = text.trim().length === 0;

  async function submitPost() {
    if (isEmpty || isOver || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        status: text.trim(),
        in_reply_to_id: replyTo?.id,
        visibility,
        spoiler_text: showCw && spoilerText.trim() ? spoilerText.trim() : undefined,
        sensitive: showCw && spoilerText.trim().length > 0,
      });
      setText(replyTo ? initialMention : '');
      if (!replyTo) {
        setSpoilerText('');
        setShowCw(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Post konnte nicht gesendet werden.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPost();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void submitPost();
    }
  }

  return (
    <form className="composer" onSubmit={handleFormSubmit}>
      <img
        src={currentUser.avatar}
        alt={getDisplayName(currentUser)}
        className="avatar"
      />
      <div className="composer-body">
        {replyTo && (
          <div className="composer-reply-hint">
            Antwort an <strong>@{replyTo.account.acct}</strong>
          </div>
        )}

        {showCw && (
          <input
            type="text"
            className="composer-cw-input"
            placeholder="Inhaltswarnung / Thema (optional)…"
            value={spoilerText}
            onChange={(e) => setSpoilerText(e.target.value)}
          />
        )}

        <textarea
          className="composer-textarea"
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={replyTo ? 3 : 2}
          autoFocus={autoFocus}
          aria-label={replyTo ? 'Antwort verfassen' : 'Neuen Beitrag verfassen'}
        />

        {error && (
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="composer-toolbar">
          <div className="composer-tools-left">
            <button
              type="button"
              className={`composer-tool-btn ${showCw ? 'active' : ''}`}
              onClick={() => setShowCw((v) => !v)}
              title="Inhaltswarnung (CW) hinzufügen"
            >
              <AlertTriangle size={15} />
              <span>CW</span>
            </button>

            <select
              className="visibility-select"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as StatusVisibility)}
              aria-label="Sichtbarkeit"
            >
              {(Object.keys(VISIBILITY_LABELS) as StatusVisibility[]).map((vis) => (
                <option key={vis} value={vis}>
                  {VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
          </div>

          <div className="composer-tools-right">
            <span
              className={`char-counter ${isOver ? 'over' : remaining <= 40 ? 'warn' : ''}`}
              aria-live="polite"
            >
              {remaining}
            </span>
            <button
              type="submit"
              className="btn-primary"
              disabled={isEmpty || isOver || submitting}
            >
              {submitting ? (
                <span className="spinner" style={{ width: 15, height: 15, borderWidth: 2 }} />
              ) : (
                <>
                  <Send size={14} />
                  <span>{submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
