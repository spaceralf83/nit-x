import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, Relationship, Status } from '../types/mastodon';
import {
  formatCount,
  getDisplayName,
  sanitizeDisplayNameHtml,
  sanitizeStatusHtml,
} from '../utils/format';
import { StatusCard } from './StatusCard';

interface ProfileViewProps {
  client: FediverseClient;
  account: Account;
  currentUser: Account;
  relationship?: Relationship;
  onBack: () => void;
  onEnsureRelationships: (ids: string[]) => Promise<void>;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onDelete: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function ProfileView({
  client,
  account: initialAccount,
  currentUser,
  relationship,
  onBack,
  onEnsureRelationships,
  onToggleFollow,
  onReply,
  onToggleLike,
  onToggleBoost,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: ProfileViewProps) {
  const [account, setAccount] = useState<Account>(initialAccount);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [nextMaxId, setNextMaxId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [hoverFollow, setHoverFollow] = useState(false);

  const isMe = account.id === currentUser.id;
  const isFollowing = Boolean(relationship?.following);
  const isRequested = Boolean(relationship?.requested);

  useEffect(() => {
    setAccount(initialAccount);
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const [freshAccount, page] = await Promise.all([
          client.getAccount(initialAccount.id).catch(() => initialAccount),
          client.getAccountStatuses(initialAccount.id),
        ]);
        if (cancelled) return;
        setAccount(freshAccount);
        setStatuses(page.items);
        setNextMaxId(page.nextMaxId);
        if (freshAccount.id !== currentUser.id) {
          void onEnsureRelationships([freshAccount.id]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [client, initialAccount, currentUser.id, onEnsureRelationships]);

  async function handleLoadMore() {
    if (!nextMaxId || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await client.getAccountStatuses(account.id, nextMaxId);
      setStatuses((prev) => [...prev, ...page.items]);
      setNextMaxId(page.nextMaxId);
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleFollowToggle() {
    if (followBusy) return;
    setFollowBusy(true);
    try {
      await onToggleFollow(account.id, isFollowing || isRequested);
    } finally {
      setFollowBusy(false);
    }
  }

  const displayNameHtml = sanitizeDisplayNameHtml(getDisplayName(account), account.emojis);
  const bioHtml = sanitizeStatusHtml(account.note, account.emojis);
  const hasRealHeader =
    account.header && !account.header.endsWith('/missing.png');

  return (
    <section aria-label={`Profil von ${getDisplayName(account)}`}>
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
              <div className="header-subtitle">
                {formatCount(account.statuses_count) || '0'} Beiträge
              </div>
            </div>
          </div>
        </div>
      </header>

      {hasRealHeader ? (
        <img
          src={account.header}
          alt=""
          className="profile-banner"
        />
      ) : (
        <div className="profile-banner-placeholder" />
      )}

      <div className="profile-info">
        <div className="profile-top-row">
          <img
            src={account.avatar}
            alt={getDisplayName(account)}
            className="avatar avatar-profile"
          />

          {!isMe && (
            <button
              type="button"
              className={
                isFollowing || isRequested ? 'btn-outline following' : 'btn-solid'
              }
              disabled={followBusy}
              onClick={handleFollowToggle}
              onMouseEnter={() => setHoverFollow(true)}
              onMouseLeave={() => setHoverFollow(false)}
            >
              {followBusy
                ? '…'
                : isRequested
                  ? 'Angefragt'
                  : isFollowing
                    ? hoverFollow
                      ? 'Entfolgen'
                      : 'Folge ich'
                    : 'Folgen'}
            </button>
          )}
        </div>

        <h2
          className="profile-name"
          dangerouslySetInnerHTML={{ __html: displayNameHtml }}
        />
        <div className="profile-handle">
          @{account.acct}
          {relationship?.followed_by && (
            <span className="follows-you-badge">Folgt dir</span>
          )}
        </div>

        {account.note && (
          <div
            className="profile-bio status-content"
            dangerouslySetInnerHTML={{ __html: bioHtml }}
          />
        )}

        <div className="profile-stats">
          <span>
            <strong>{formatCount(account.following_count) || '0'}</strong> Folge ich
          </span>
          <span>
            <strong>{formatCount(account.followers_count) || '0'}</strong> Follower
          </span>
          <span>
            <strong>{formatCount(account.statuses_count) || '0'}</strong> Beiträge
          </span>
        </div>
      </div>

      {loading ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : statuses.length === 0 ? (
        <div className="empty-state">
          <h2>Noch keine Beiträge</h2>
          <p>Dieser Account hat bisher noch nichts veröffentlicht.</p>
        </div>
      ) : (
        <>
          {statuses.map((st) => (
            <StatusCard
              key={st.id}
              status={st}
              currentUserId={currentUser.id}
              onReply={onReply}
              onToggleLike={async (target) => {
                await onToggleLike(target);
                setStatuses((prev) =>
                  prev.map((item) => {
                    if (item.id === target.id) {
                      return {
                        ...item,
                        favourited: !item.favourited,
                        favourites_count: item.favourited
                          ? Math.max(0, item.favourites_count - 1)
                          : item.favourites_count + 1,
                      };
                    }
                    if (item.reblog && item.reblog.id === target.id) {
                      return {
                        ...item,
                        reblog: {
                          ...item.reblog,
                          favourited: !item.reblog.favourited,
                          favourites_count: item.reblog.favourited
                            ? Math.max(0, item.reblog.favourites_count - 1)
                            : item.reblog.favourites_count + 1,
                        },
                      };
                    }
                    return item;
                  }),
                );
              }}
              onToggleBoost={async (target) => {
                await onToggleBoost(target);
                setStatuses((prev) =>
                  prev.map((item) => {
                    if (item.id === target.id) {
                      return {
                        ...item,
                        reblogged: !item.reblogged,
                        reblogs_count: item.reblogged
                          ? Math.max(0, item.reblogs_count - 1)
                          : item.reblogs_count + 1,
                      };
                    }
                    if (item.reblog && item.reblog.id === target.id) {
                      return {
                        ...item,
                        reblog: {
                          ...item.reblog,
                          reblogged: !item.reblog.reblogged,
                          reblogs_count: item.reblog.reblogged
                            ? Math.max(0, item.reblog.reblogs_count - 1)
                            : item.reblog.reblogs_count + 1,
                        },
                      };
                    }
                    return item;
                  }),
                );
              }}
              onDelete={async (target) => {
                await onDelete(target);
                setStatuses((prev) => prev.filter((item) => item.id !== target.id));
              }}
              onOpenThread={onOpenThread}
              onSelectAccount={onSelectAccount}
            />
          ))}

          {nextMaxId && (
            <button
              type="button"
              className="load-more-btn"
              onClick={handleLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? 'Lade weitere Beiträge…' : 'Weitere Beiträge laden'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
