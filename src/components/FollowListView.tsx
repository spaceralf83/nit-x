import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, Relationship } from '../types/mastodon';
import { getDisplayName, sanitizeDisplayNameHtml } from '../utils/format';
import { AccountRow } from './AccountRow';

export type FollowListTab = 'followers' | 'following';

interface FollowListViewProps {
  client: FediverseClient;
  account: Account;
  initialTab: FollowListTab;
  currentUser: Account;
  relationships: Record<string, Relationship>;
  onBack: () => void;
  onEnsureRelationships: (ids: string[]) => Promise<void>;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
  onSelectAccount: (account: Account) => void;
}

export function FollowListView({
  client,
  account,
  initialTab,
  currentUser,
  relationships,
  onBack,
  onEnsureRelationships,
  onToggleFollow,
  onSelectAccount,
}: FollowListViewProps) {
  const [tab, setTab] = useState<FollowListTab>(initialTab);
  const [items, setItems] = useState<Account[]>([]);
  const [nextMaxId, setNextMaxId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const page =
          tab === 'following'
            ? await client.getAccountFollowing(account.id)
            : await client.getAccountFollowers(account.id);
        if (cancelled) return;
        setItems(page.items);
        setNextMaxId(page.nextMaxId);
        const idsToCheck = page.items
          .map((a) => a.id)
          .filter((id) => id !== currentUser.id);
        if (idsToCheck.length > 0) {
          void onEnsureRelationships(idsToCheck);
        }
      } catch (err) {
        if (cancelled) return;
        setItems([]);
        setNextMaxId(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Kontenliste konnte nicht geladen werden.',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [client, account.id, tab, currentUser.id, onEnsureRelationships]);

  async function handleLoadMore() {
    if (!nextMaxId || loadingMore) return;
    setLoadingMore(true);
    try {
      const page =
        tab === 'following'
          ? await client.getAccountFollowing(account.id, nextMaxId)
          : await client.getAccountFollowers(account.id, nextMaxId);
      setItems((prev) => {
        const existing = new Set(prev.map((a) => a.id));
        const unique = page.items.filter((a) => !existing.has(a.id));
        return [...prev, ...unique];
      });
      setNextMaxId(page.nextMaxId);
      const idsToCheck = page.items
        .map((a) => a.id)
        .filter((id) => id !== currentUser.id);
      if (idsToCheck.length > 0) {
        void onEnsureRelationships(idsToCheck);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  const displayNameHtml = sanitizeDisplayNameHtml(getDisplayName(account), account.emojis);

  return (
    <section
      aria-label={
        tab === 'following'
          ? `Konten, denen ${getDisplayName(account)} folgt`
          : `Follower von ${getDisplayName(account)}`
      }
    >
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <button
              type="button"
              className="icon-btn"
              onClick={onBack}
              aria-label="Zurück"
            >
              <ArrowLeft size={20} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1
                className="header-title"
                dangerouslySetInnerHTML={{ __html: displayNameHtml }}
              />
              <div className="header-subtitle">@{account.acct}</div>
            </div>
          </div>
        </div>

        <div className="tabs-row" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'followers'}
            className={`tab-btn ${tab === 'followers' ? 'active' : ''}`}
            onClick={() => setTab('followers')}
          >
            Follower
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'following'}
            className={`tab-btn ${tab === 'following' ? 'active' : ''}`}
            onClick={() => setTab('following')}
          >
            Folge ich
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

      {loading ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <h2>
            {tab === 'following' ? 'Folgt noch niemandem' : 'Noch keine Follower'}
          </h2>
          <p>
            {tab === 'following'
              ? 'Dieser Account folgt bisher keinen sichtbaren Konten.'
              : 'Dieser Account hat bisher keine sichtbaren Follower.'}
          </p>
        </div>
      ) : (
        <>
          {items.map((acc) => (
            <AccountRow
              key={acc.id}
              account={acc}
              relationship={relationships[acc.id]}
              currentUserId={currentUser.id}
              onSelectAccount={onSelectAccount}
              onToggleFollow={onToggleFollow}
            />
          ))}

          {nextMaxId && (
            <button
              type="button"
              className="load-more-btn"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
            >
              {loadingMore ? 'Lade weitere Konten…' : 'Weitere Konten laden'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
