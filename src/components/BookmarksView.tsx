import { RefreshCw } from 'lucide-react';
import type { Account, Status } from '../types/mastodon';
import { StatusCard } from './StatusCard';

interface BookmarksViewProps {
  currentUserId: string;
  statuses: Status[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore: () => void;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark: (status: Status) => Promise<void>;
  onDelete: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function BookmarksView({
  currentUserId,
  statuses,
  loading,
  loadingMore,
  hasMore,
  error,
  onRefresh,
  onLoadMore,
  onReply,
  onToggleLike,
  onToggleBoost,
  onToggleBookmark,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: BookmarksViewProps) {
  return (
    <section aria-label="Lesezeichen">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <h1 className="header-title">Lesezeichen</h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Lesezeichen aktualisieren"
            title="Aktualisieren"
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      {error && (
        <div style={{ padding: 16 }}>
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        </div>
      )}

      {loading && statuses.length === 0 ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : statuses.length === 0 ? (
        <div className="empty-state">
          <h2>Noch keine Lesezeichen</h2>
          <p>
            Speichere Beiträge mit dem Lesezeichen-Symbol, um sie hier jederzeit schnell
            wiederzufinden.
          </p>
        </div>
      ) : (
        <>
          {statuses.map((status) => (
            <StatusCard
              key={status.id}
              status={status}
              currentUserId={currentUserId}
              onReply={onReply}
              onToggleLike={onToggleLike}
              onToggleBoost={onToggleBoost}
              onToggleBookmark={onToggleBookmark}
              onDelete={onDelete}
              onOpenThread={onOpenThread}
              onSelectAccount={onSelectAccount}
            />
          ))}

          {hasMore && (
            <button
              type="button"
              className="load-more-btn"
              onClick={onLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? 'Lade ältere Lesezeichen…' : 'Ältere Lesezeichen laden'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
