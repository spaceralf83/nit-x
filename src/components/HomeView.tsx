import { RefreshCw } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, CreateStatusPayload, Status, StatusTag } from '../types/mastodon';
import { Composer } from './Composer';
import { StatusCard } from './StatusCard';

interface HomeViewProps {
  client: FediverseClient;
  currentUser: Account;
  maxCharacters: number;
  knownHashtags: StatusTag[];
  statuses: Status[];
  pendingNewCount: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  onRefresh: () => void;
  onShowNewPosts: () => void;
  onLoadMore: () => void;
  onCreatePost: (payload: CreateStatusPayload) => Promise<void>;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark: (status: Status) => Promise<void>;
  onDelete: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function HomeView({
  client,
  currentUser,
  maxCharacters,
  knownHashtags,
  statuses,
  pendingNewCount,
  loading,
  loadingMore,
  hasMore,
  error,
  onRefresh,
  onShowNewPosts,
  onLoadMore,
  onCreatePost,
  onReply,
  onToggleLike,
  onToggleBoost,
  onToggleBookmark,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: HomeViewProps) {
  return (
    <section aria-label="Home Timeline">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <h1 className="header-title">Startseite</h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Timeline aktualisieren"
            title="Aktualisieren"
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      <div className="home-composer">
        <Composer
          client={client}
          currentUser={currentUser}
          maxCharacters={maxCharacters}
          knownHashtags={knownHashtags}
          onSubmit={onCreatePost}
        />
      </div>

      {pendingNewCount > 0 && (
        <button
          id="show-new-posts-banner"
          type="button"
          className="new-posts-banner"
          onClick={onShowNewPosts}
        >
          {pendingNewCount === 1
            ? '1 neuen Beitrag anzeigen'
            : `${pendingNewCount} neue Beiträge anzeigen`}
        </button>
      )}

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
          <h2>Deine Timeline ist noch leer</h2>
          <p>
            Suche nach Accounts im Fediverse und folge ihnen, oder verfasse deinen ersten Beitrag.
          </p>
        </div>
      ) : (
        <>
          {statuses.map((status) => (
            <StatusCard
              key={status.id}
              status={status}
              currentUserId={currentUser.id}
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
              {loadingMore ? 'Lade ältere Beiträge…' : 'Ältere Beiträge laden'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
