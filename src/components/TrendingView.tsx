import {
  ChevronRight,
  RefreshCw,
  Settings2,
  TrendingUp,
} from 'lucide-react';
import type {
  AggregatedTrend,
  TrendInstanceError,
} from '../api/trends';
import { formatCount } from '../utils/format';
import { getTrendInstanceHost } from '../utils/trendInstances';

interface TrendingViewProps {
  instances: string[];
  trends: AggregatedTrend[];
  errors: TrendInstanceError[];
  loading: boolean;
  fetchedAt: number | null;
  onRefresh: () => void;
  onSelectTrend: (name: string) => void;
  onOpenSettings: () => void;
}

export function TrendingView({
  instances,
  trends,
  errors,
  loading,
  fetchedAt,
  onRefresh,
  onSelectTrend,
  onOpenSettings,
}: TrendingViewProps) {
  return (
    <section aria-label="Trending">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <div>
              <h1 className="header-title">Trending</h1>
              <div className="header-subtitle">
                {instances.length} {instances.length === 1 ? 'Instanz' : 'Instanzen'}
              </div>
            </div>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenSettings}
              aria-label="Trending-Instanzen verwalten"
              title="Trending-Instanzen verwalten"
            >
              <Settings2 size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Trends aktualisieren"
              title="Aktualisieren"
            >
              <RefreshCw size={18} className={loading ? 'spin-icon' : undefined} />
            </button>
          </div>
        </div>
      </header>

      <div className="trending-summary">
        <TrendingUp size={20} aria-hidden="true" />
        <div>
          <strong>Hashtags aus mehreren Instanzen</strong>
          <p>
            Sortiert nach der summierten Nutzung in den gelieferten Trend-Zeiträumen.
            Die Werte sind instanzabhängig und keine eindeutige Fediverse-Reichweite.
          </p>
          {fetchedAt && (
            <span>
              Zuletzt geladen um{' '}
              {new Date(fetchedAt).toLocaleTimeString('de-DE', {
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              Uhr
            </span>
          )}
        </div>
      </div>

      {errors.length > 0 && (
        <div className="trending-errors" role="alert">
          {errors.map((error) => (
            <div className="alert-box alert-error" key={error.instanceUrl || 'general'}>
              <strong>
                {error.instanceUrl
                  ? getTrendInstanceHost(error.instanceUrl)
                  : 'Trending'}
              </strong>
              <span>{error.message}</span>
            </div>
          ))}
        </div>
      )}

      {loading && trends.length === 0 ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : trends.length === 0 ? (
        <div className="empty-state">
          <h2>
            {instances.length === 0 ? 'Keine Instanzen ausgewählt' : 'Keine Trends verfügbar'}
          </h2>
          <p>
            {instances.length === 0
              ? 'Füge in den Einstellungen bis zu vier Mastodon-Instanzen hinzu.'
              : 'Die ausgewählten Instanzen liefern gerade keine Hashtag-Trends.'}
          </p>
          <button type="button" className="btn-solid" onClick={onOpenSettings}>
            Instanzen verwalten
          </button>
        </div>
      ) : (
        <div className="trending-list">
          {trends.map((trend, index) => (
            <button
              type="button"
              className="trending-item"
              key={trend.name.toLowerCase()}
              onClick={() => onSelectTrend(trend.name)}
            >
              <span className="trending-rank" aria-hidden="true">
                {index + 1}
              </span>
              <span className="trending-item-main">
                <strong>#{trend.name}</strong>
                <span className="trending-item-meta">
                  {formatCount(trend.uses) || '0'} Beiträge · {trend.sources.length}{' '}
                  {trend.sources.length === 1 ? 'Instanz' : 'Instanzen'}
                </span>
                <span className="trending-item-sources">
                  {trend.sources
                    .map((source) => getTrendInstanceHost(source.instanceUrl))
                    .join(' · ')}
                </span>
              </span>
              <ChevronRight size={19} className="trending-item-chevron" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
