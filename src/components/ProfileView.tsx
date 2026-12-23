import { useEffect, useState } from 'react';
import { ArrowLeft, BellPlus, BellRing } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type {
  Account,
  Relationship,
  Status,
  UpdateProfilePayload,
} from '../types/mastodon';
import {
  formatCount,
  getDisplayName,
  sanitizeDisplayNameHtml,
  sanitizeStatusHtml,
} from '../utils/format';
import { EditProfileModal } from './EditProfileModal';
import type { FollowListTab } from './FollowListView';
import { StatusCard } from './StatusCard';

interface ProfileViewProps {
  client: FediverseClient;
  account: Account;
  currentUser: Account;
  relationship?: Relationship;
  onBack: () => void;
  onEnsureRelationships: (ids: string[]) => Promise<void>;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
  onToggleNotify: (accountId: string, currentlyNotifying: boolean) => Promise<void>;
  onOpenFollowList: (account: Account, tab: FollowListTab) => void;
  onUpdateProfile: (payload: UpdateProfilePayload) => Promise<Account>;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark: (status: Status) => Promise<void>;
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
  onToggleNotify,
  onOpenFollowList,
  onUpdateProfile,
  onReply,
  onToggleLike,
  onToggleBoost,
  onToggleBookmark,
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
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [hoverFollow, setHoverFollow] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const isMe = account.id === currentUser.id;
  const isFollowing = Boolean(relationship?.following);
  const isRequested = Boolean(relationship?.requested);
  const isNotifying = Boolean(relationship?.notifying);

  useEffect(() => {
    setAccount(initialAccount);
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const accountPromise =
          initialAccount.id === currentUser.id
            ? client.verifyCredentials().catch(() => initialAccount)
            : client.getAccount(initialAccount.id).catch(() => initialAccount);
        const [freshAccount, page] = await Promise.all([
          accountPromise,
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

  async function handleNotifyToggle() {
    if (notifyBusy || !isFollowing) return;
    setNotifyBusy(true);
    try {
      await onToggleNotify(account.id, isNotifying);
    } finally {
      setNotifyBusy(false);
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

          <div className="profile-actions">
            {isMe ? (
              <button
                id="edit-profile-btn"
                type="button"
                className="btn-outline"
                onClick={() => setEditModalOpen(true)}
              >
                Profil bearbeiten
              </button>
            ) : (
              <>
                {isFollowing && (
                  <button
                    id="account-notify-btn"
                    type="button"
                    className={`profile-notify-btn ${isNotifying ? 'active' : ''}`}
                    disabled={notifyBusy}
                    onClick={handleNotifyToggle}
                    aria-pressed={isNotifying}
                    aria-label={
                      isNotifying
                        ? `Beitrags-Mitteilungen für @${account.acct} deaktivieren`
                        : `Mitteilungen für neue Beiträge von @${account.acct} aktivieren`
                    }
                    title={
                      isNotifying
                        ? 'Beitrags-Mitteilungen aktiv (zum Deaktivieren klicken)'
                        : 'Mitteilungen für neue Beiträge aktivieren'
                    }
                  >
                    {isNotifying ? <BellRing size={18} /> : <BellPlus size={18} />}
                  </button>
                )}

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
              </>
            )}
          </div>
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
          <button
            type="button"
            className="profile-stat-btn"
            onClick={() => onOpenFollowList(account, 'following')}
          >
            <strong>{formatCount(account.following_count) || '0'}</strong> Folge ich
          </button>
          <button
            type="button"
            className="profile-stat-btn"
            onClick={() => onOpenFollowList(account, 'followers')}
          >
            <strong>{formatCount(account.followers_count) || '0'}</strong> Follower
          </button>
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

      {editModalOpen && isMe && (
        <EditProfileModal
          account={account}
          onClose={() => setEditModalOpen(false)}
          onSave={async (payload) => {
            const updated = await onUpdateProfile(payload);
            setAccount(updated);
            setStatuses((prev) =>
              prev.map((st) => ({
                ...st,
                account: st.account.id === updated.id ? updated : st.account,
                reblog:
                  st.reblog && st.reblog.account.id === updated.id
                    ? { ...st.reblog, account: updated }
                    : st.reblog,
              })),
            );
          }}
        />
      )}
    </section>
  );
}
