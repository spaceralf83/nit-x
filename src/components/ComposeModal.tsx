import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Account, CreateStatusPayload, Status } from '../types/mastodon';
import { formatRelativeTime, getDisplayName, stripHtml } from '../utils/format';
import { Composer } from './Composer';

interface ComposeModalProps {
  currentUser: Account;
  maxCharacters: number;
  replyTo?: Status | null;
  onClose: () => void;
  onSubmit: (payload: CreateStatusPayload) => Promise<void>;
}

export function ComposeModal({
  currentUser,
  maxCharacters,
  replyTo,
  onClose,
  onSubmit,
}: ComposeModalProps) {
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={replyTo ? 'Antwort verfassen' : 'Neuen Beitrag verfassen'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Schließen"
          >
            <X size={20} />
          </button>
          <span className="modal-title">
            {replyTo ? 'Antwort verfassen' : 'Neuer Beitrag'}
          </span>
          <span style={{ width: 36 }} />
        </div>

        {replyTo && (
          <div className="modal-reply-preview">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <img
                src={replyTo.account.avatar}
                alt={getDisplayName(replyTo.account)}
                className="avatar"
              />
              <div className="modal-reply-line" />
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingBottom: 8 }}>
              <div className="status-header">
                <span className="status-author-name">{getDisplayName(replyTo.account)}</span>
                <span className="status-author-handle">@{replyTo.account.acct}</span>
                <span className="status-dot">·</span>
                <span className="status-time">{formatRelativeTime(replyTo.created_at)}</span>
              </div>
              <div className="notification-snippet" style={{ marginTop: 4 }}>
                {stripHtml(replyTo.content)}
              </div>
            </div>
          </div>
        )}

        <Composer
          currentUser={currentUser}
          maxCharacters={maxCharacters}
          replyTo={replyTo}
          placeholder={replyTo ? 'Deine Antwort posten…' : 'Was passiert gerade?'}
          submitLabel={replyTo ? 'Antworten' : 'Posten'}
          autoFocus
          onSubmit={async (payload) => {
            await onSubmit(payload);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
