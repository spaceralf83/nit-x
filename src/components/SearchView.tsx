import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, Relationship, Status } from '../types/mastodon';
import { AccountRow } from './AccountRow';
import { StatusCard } from './StatusCard';

interface SearchViewProps {
  client: FediverseClient;
  currentUser: Account;
  initialQuery?: string;
  relationships: Record<string, Relationship>;
  onEnsureRelationships: (ids: string[]) => Promise<void>;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function SearchView({
  client,
  currentUser,
  initialQuery = '',
  relationships,
  onEnsureRelationships,
  onToggleFollow,
  onReply,
  onToggleLike,
  onToggleBoost,
  onToggleBookmark,
  onOpenThread,
  onSelectAccount,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<'accounts' | 'statuses'>(
    initialQuery.trim().startsWith('#') ? 'statuses' : 'accounts',
  );
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
    setTab(initialQuery.trim().startsWith('#') ? 'statuses' : 'accounts');
  }, [initialQuery]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setAccounts([]);
      setStatuses([]);
      setHasSearched(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await client.search(trimmed, undefined, true);
        if (cancelled) return;
        setAccounts(res.accounts);
        setStatuses(res.statuses);
        setHasSearched(true);
        if (res.accounts.length > 0) {
          void onEnsureRelationships(res.accounts.map((a) => a.id));
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Suche fehlgeschlagen.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, client, onEnsureRelationships]);

  return (
    <section aria-label="Suche">
      <header className="sticky-header">
        <div className="header-bar" style={{ gap: 10 }}>
          <div className="search-box" style={{ flex: 1 }}>
            <Search size={17} className="search-box-icon" />
            <input
              id="main-search-input"
              type="text"
              className="search-input"
              placeholder="Accounts (@user@server) oder Beiträge suchen…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setQuery('')}
                aria-label="Suche leeren"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="tabs-row" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'accounts'}
            className={`tab-btn ${tab === 'accounts' ? 'active' : ''}`}
            onClick={() => setTab('accounts')}
          >
            Accounts {hasSearched ? `(${accounts.length})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'statuses'}
            className={`tab-btn ${tab === 'statuses' ? 'active' : ''}`}
            onClick={() => setTab('statuses')}
          >
            Beiträge {hasSearched ? `(${statuses.length})` : ''}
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
      ) : !hasSearched ? (
        <div className="empty-state">
          <h2>Fediverse durchsuchen</h2>
          <p>
            Gib einen Namen, ein Handle wie <code>@gotosocial@superseriousbusiness.org</code> oder
            ein Stichwort ein.
          </p>
        </div>
      ) : tab === 'accounts' ? (
        accounts.length === 0 ? (
          <div className="empty-state">
            <h2>Keine Accounts gefunden</h2>
            <p>Für Remote-Accounts hilft oft das vollständige Handle inkl. Domain.</p>
          </div>
        ) : (
          accounts.map((acc) => (
            <AccountRow
              key={acc.id}
              account={acc}
              relationship={relationships[acc.id]}
              currentUserId={currentUser.id}
              onSelectAccount={onSelectAccount}
              onToggleFollow={onToggleFollow}
            />
          ))
        )
      ) : statuses.length === 0 ? (
        <div className="empty-state">
          <h2>Keine Beiträge gefunden</h2>
          <p>Versuche es mit einem anderen Suchbegriff.</p>
        </div>
      ) : (
        statuses.map((st) => (
          <StatusCard
            key={st.id}
            status={st}
            currentUserId={currentUser.id}
            onReply={onReply}
            onToggleLike={onToggleLike}
            onToggleBoost={onToggleBoost}
            onToggleBookmark={async (target) => {
              await onToggleBookmark(target);
              setStatuses((prev) =>
                prev.map((item) => {
                  if (item.id === target.id) {
                    return { ...item, bookmarked: !item.bookmarked };
                  }
                  if (item.reblog && item.reblog.id === target.id) {
                    return {
                      ...item,
                      reblog: { ...item.reblog, bookmarked: !item.reblog.bookmarked },
                    };
                  }
                  return item;
                }),
              );
            }}
            onOpenThread={onOpenThread}
            onSelectAccount={onSelectAccount}
          />
        ))
      )}
    </section>
  );
}
