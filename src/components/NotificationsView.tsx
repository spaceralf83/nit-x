import { useState } from 'react';
import {
  AtSign,
  Bell,
  BellRing,
  Heart,
  RefreshCw,
  Repeat2,
  UserPlus,
} from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, Notification, Status } from '../types/mastodon';
import { formatRelativeTime, getDisplayName, stripHtml } from '../utils/format';
import { PushNotificationSettings } from './PushNotificationSettings';
import { StatusCard } from './StatusCard';

interface NotificationsViewProps {
  client: FediverseClient;
  currentUser: Account;
  vapidPublicKey?: string;
  scopes?: string;
  onReauthenticate: () => void;
  notifications: Notification[];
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
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function NotificationsView({
  client,
  currentUser,
  vapidPublicKey,
  scopes,
  onReauthenticate,
  notifications,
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
  onOpenThread,
  onSelectAccount,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'all' | 'mentions'>('all');

  const filtered =
    tab === 'mentions'
      ? notifications.filter((n) => n.type === 'mention')
      : notifications;

  function renderIcon(type: string) {
    switch (type) {
      case 'favourite':
        return <Heart size={20} fill="currentColor" className="notif-icon-like" />;
      case 'reblog':
        return <Repeat2 size={21} className="notif-icon-boost" />;
      case 'follow':
      case 'follow_request':
        return <UserPlus size={20} className="notif-icon-follow" />;
      case 'mention':
        return <AtSign size={20} className="notif-icon-mention" />;
      case 'status':
        return <BellRing size={20} className="notif-icon-mention" />;
      default:
        return <Bell size={20} className="notif-icon-mention" />;
    }
  }

  function renderSummary(n: Notification): string {
    const name = getDisplayName(n.account);
    switch (n.type) {
      case 'favourite':
        return `${name} gefällt dein Beitrag`;
      case 'reblog':
        return `${name} hat deinen Beitrag geboostet`;
      case 'follow':
        return `${name} folgt dir jetzt`;
      case 'follow_request':
        return `${name} möchte dir folgen`;
      case 'status':
        return `${name} hat etwas Neues gepostet`;
      case 'update':
        return `${name} hat einen Beitrag bearbeitet`;
      case 'poll':
        return `Eine Umfrage von ${name} ist beendet`;
      default:
        return `${name} (${n.type})`;
    }
  }

  return (
    <section aria-label="Mitteilungen">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <h1 className="header-title">Mitteilungen</h1>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Mitteilungen aktualisieren"
            title="Aktualisieren"
          >
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabs-row" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            className={`tab-btn ${tab === 'all' ? 'active' : ''}`}
            onClick={() => setTab('all')}
          >
            Alle
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mentions'}
            className={`tab-btn ${tab === 'mentions' ? 'active' : ''}`}
            onClick={() => setTab('mentions')}
          >
            Erwähnungen
          </button>
        </div>
      </header>

      <PushNotificationSettings
        client={client}
        vapidPublicKey={vapidPublicKey}
        scopes={scopes}
        onReauthenticate={onReauthenticate}
      />

      {error && (
        <div style={{ padding: 16 }}>
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        </div>
      )}

      {loading && notifications.length === 0 ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2>Noch keine Mitteilungen</h2>
          <p>
            {tab === 'mentions'
              ? 'Wenn dich jemand erwähnt oder dir antwortet, erscheint es hier.'
              : 'Likes, Boosts, neue Follower und Erwähnungen erscheinen hier.'}
          </p>
        </div>
      ) : (
        <>
          {filtered.map((n) => {
            if (n.type === 'mention' && n.status) {
              return (
                <StatusCard
                  key={n.id}
                  status={n.status}
                  currentUserId={currentUser.id}
                  onReply={onReply}
                  onToggleLike={onToggleLike}
                  onToggleBoost={onToggleBoost}
                  onToggleBookmark={onToggleBookmark}
                  onOpenThread={onOpenThread}
                  onSelectAccount={onSelectAccount}
                />
              );
            }

            return (
              <article
                key={n.id}
                className="notification-item"
                onClick={() => {
                  if (n.status) {
                    onOpenThread(n.status);
                  } else {
                    onSelectAccount(n.account);
                  }
                }}
              >
                <div className="notification-icon-col">{renderIcon(n.type)}</div>
                <div className="notification-body">
                  <div className="notification-top">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAccount(n.account);
                      }}
                      aria-label={`Profil von ${getDisplayName(n.account)}`}
                    >
                      <img
                        src={n.account.avatar}
                        alt={getDisplayName(n.account)}
                        className="avatar avatar-sm"
                        loading="lazy"
                      />
                    </button>
                    <time className="status-time" dateTime={n.created_at}>
                      {formatRelativeTime(n.created_at)}
                    </time>
                  </div>

                  <div className="notification-summary">
                    <strong>{renderSummary(n)}</strong>
                  </div>

                  {n.status && (
                    <div className="notification-snippet">{stripHtml(n.status.content)}</div>
                  )}
                </div>
              </article>
            );
          })}

          {hasMore && (
            <button
              type="button"
              className="load-more-btn"
              onClick={onLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? 'Lade ältere Mitteilungen…' : 'Ältere Mitteilungen laden'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
