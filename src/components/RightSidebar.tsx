import { useEffect, useState, type FormEvent } from 'react';
import { ChevronRight, Search, TrendingUp, X } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { AggregatedTrend } from '../api/trends';
import type { Account, InstanceInfo, Relationship } from '../types/mastodon';
import { formatCount } from '../utils/format';
import { getTrendInstanceHost } from '../utils/trendInstances';
import { AccountRow } from './AccountRow';

interface RightSidebarProps {
  client: FediverseClient;
  currentUser: Account;
  instanceInfo: InstanceInfo | null;
  relationships: Record<string, Relationship>;
  onEnsureRelationships: (ids: string[]) => Promise<void>;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
  onSelectAccount: (account: Account) => void;
  onOpenFullSearch: (query: string) => void;
  trends: AggregatedTrend[];
  trendsLoading: boolean;
  hasTrendInstances: boolean;
  onSelectTrend: (name: string) => void;
  onOpenTrending: () => void;
  onOpenSettings: () => void;
}

export function RightSidebar({
  client,
  currentUser,
  instanceInfo,
  relationships,
  onEnsureRelationships,
  onToggleFollow,
  onSelectAccount,
  onOpenFullSearch,
  trends,
  trendsLoading,
  hasTrendInstances,
  onSelectTrend,
  onOpenTrending,
  onOpenSettings,
}: RightSidebarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Account[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await client.search(trimmed, 'accounts', true);
        if (cancelled) return;
        const top = res.accounts.slice(0, 5);
        setResults(top);
        if (top.length > 0) {
          void onEnsureRelationships(top.map((a) => a.id));
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, client, onEnsureRelationships]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (query.trim()) {
      onOpenFullSearch(query.trim());
    }
  }

  return (
    <aside className="right-sidebar" aria-label="Suche, Server-Informationen und Trending">
      <form onSubmit={handleSubmit}>
        <div className="search-box">
          <Search size={17} className="search-box-icon" />
          <input
            id="sidebar-search-input"
            type="text"
            className="search-input"
            placeholder="Accounts suchen…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
      </form>

      {query.trim() && (
        <div className="sidebar-card">
          <h2 className="sidebar-card-title">Suchergebnisse</h2>
          {searching ? (
            <div className="loading-center" style={{ padding: 20 }}>
              <span className="spinner" />
            </div>
          ) : results.length === 0 ? (
            <div className="sidebar-card-body">Keine Accounts gefunden.</div>
          ) : (
            <>
              {results.map((acc) => (
                <AccountRow
                  key={acc.id}
                  account={acc}
                  relationship={relationships[acc.id]}
                  currentUserId={currentUser.id}
                  compact
                  onSelectAccount={onSelectAccount}
                  onToggleFollow={onToggleFollow}
                />
              ))}
              <button
                type="button"
                className="load-more-btn"
                style={{ borderBottom: 'none', padding: 12 }}
                onClick={() => onOpenFullSearch(query.trim())}
              >
                Alle Ergebnisse für „{query.trim()}“
              </button>
            </>
          )}
        </div>
      )}

      <div className="sidebar-card">
        <h2 className="sidebar-card-title">Verbundener Server</h2>
        <div className="sidebar-card-body">
          <div className="instance-meta-row">
            <span>Instanz</span>
            <span className="instance-meta-value">
              {instanceInfo?.domain || new URL(client.instanceUrl).host}
            </span>
          </div>
          {instanceInfo?.version && (
            <div className="instance-meta-row">
              <span>Software</span>
              <span className="instance-meta-value" title={instanceInfo.version}>
                {instanceInfo.version}
              </span>
            </div>
          )}
          <div className="instance-meta-row">
            <span>Zeichenlimit</span>
            <span className="instance-meta-value">
              {instanceInfo?.maxCharacters || 500}
            </span>
          </div>
          <div className="instance-meta-row">
            <span>Modus</span>
            <span className="instance-meta-value">
              {client.isDemo ? 'Demo (Lokal)' : 'OAuth2 Live'}
            </span>
          </div>
        </div>
      </div>

      <div className="sidebar-card trending-sidebar-card">
        <div className="sidebar-card-title-row">
          <h2 className="sidebar-card-title">Trending</h2>
          <TrendingUp size={18} aria-hidden="true" />
        </div>
        {trendsLoading && trends.length === 0 ? (
          <div className="loading-center trending-sidebar-loading">
            <span className="spinner" />
          </div>
        ) : trends.length === 0 ? (
          <div className="sidebar-card-body trending-sidebar-empty">
            <p>
              {hasTrendInstances
                ? 'Die ausgewählten Instanzen liefern gerade keine Trends.'
                : 'Wähle Instanzen aus, um gemeinsame Hashtag-Trends zu sehen.'}
            </p>
            {!hasTrendInstances && (
              <button type="button" onClick={onOpenSettings}>
                Instanzen auswählen
              </button>
            )}
          </div>
        ) : (
          <div className="trending-sidebar-list">
            {trends.slice(0, 5).map((trend, index) => (
              <button
                type="button"
                className="trending-sidebar-item"
                key={trend.name.toLowerCase()}
                title={trend.sources
                  .map((source) => getTrendInstanceHost(source.instanceUrl))
                  .join(', ')}
                onClick={() => onSelectTrend(trend.name)}
              >
                <span className="trending-sidebar-copy">
                  <strong>#{trend.name}</strong>
                  <span>
                    {formatCount(trend.uses) || '0'} Beiträge · {trend.sources.length}{' '}
                    {trend.sources.length === 1 ? 'Instanz' : 'Instanzen'}
                  </span>
                </span>
                <span className="trending-sidebar-rank" aria-hidden="true">
                  {index + 1}
                </span>
              </button>
            ))}
          </div>
        )}
        <button type="button" className="sidebar-card-footer" onClick={onOpenTrending}>
          Alle Trending-Themen
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="sidebar-card">
        <h2 className="sidebar-card-title">Tipp</h2>
        <div className="sidebar-card-body">
          Du kannst Remote-Accounts aus dem gesamten Fediverse direkt über ihr vollständiges Handle
          suchen, z. B. <code>@user@mastodon.social</code>.
        </div>
      </div>
    </aside>
  );
}
