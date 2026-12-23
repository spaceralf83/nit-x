import { useState } from 'react';
import {
  ExternalLink,
  Heart,
  MessageCircle,
  Repeat2,
  Trash2,
} from 'lucide-react';
import type { Account, Status } from '../types/mastodon';
import {
  formatCount,
  formatFullDate,
  formatRelativeTime,
  getDisplayName,
  sanitizeDisplayNameHtml,
  sanitizeStatusHtml,
} from '../utils/format';

interface StatusCardProps {
  status: Status;
  currentUserId: string;
  focal?: boolean;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onDelete?: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function StatusCard({
  status,
  currentUserId,
  focal = false,
  onReply,
  onToggleLike,
  onToggleBoost,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: StatusCardProps) {
  const isReblog = Boolean(status.reblog);
  const target = status.reblog || status;
  const [cwExpanded, setCwExpanded] = useState(false);
  const [liking, setLiking] = useState(false);
  const [boosting, setBoosting] = useState(false);

  const hasSpoiler = Boolean(target.spoiler_text?.trim());
  const displayNameHtml = sanitizeDisplayNameHtml(
    getDisplayName(target.account),
    target.account.emojis,
  );
  const contentHtml = sanitizeStatusHtml(target.content, target.emojis);
  const canDelete = Boolean(onDelete && !isReblog && target.account.id === currentUserId);

  function handleCardClick(e: React.MouseEvent) {
    if (focal) return;
    // Ignore clicks on interactive elements or links inside post content
    const el = e.target as HTMLElement;
    if (el.closest('a, button, video, audio')) return;
    onOpenThread(target);
  }

  async function handleLike(e: React.MouseEvent) {
    e.stopPropagation();
    if (liking) return;
    setLiking(true);
    try {
      await onToggleLike(target);
    } finally {
      setLiking(false);
    }
  }

  async function handleBoost(e: React.MouseEvent) {
    e.stopPropagation();
    if (boosting) return;
    setBoosting(true);
    try {
      await onToggleBoost(target);
    } finally {
      setBoosting(false);
    }
  }

  return (
    <article
      className={`status-card ${focal ? 'focal' : ''}`}
      onClick={handleCardClick}
    >
      {isReblog && (
        <div className="status-context-banner">
          <Repeat2 size={14} />
          <span>{getDisplayName(status.account)} hat geboostet</span>
        </div>
      )}

      <div className="status-row">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectAccount(target.account);
          }}
          style={{ alignSelf: 'flex-start' }}
          aria-label={`Profil von ${getDisplayName(target.account)} öffnen`}
        >
          <img
            src={target.account.avatar}
            alt={getDisplayName(target.account)}
            className="avatar"
            loading="lazy"
          />
        </button>

        <div className="status-main">
          <div className="status-header">
            <span
              className="status-author-name"
              onClick={(e) => {
                e.stopPropagation();
                onSelectAccount(target.account);
              }}
              dangerouslySetInnerHTML={{ __html: displayNameHtml }}
            />
            <span className="status-author-handle">@{target.account.acct}</span>
            {!focal && (
              <>
                <span className="status-dot">·</span>
                <time
                  className="status-time"
                  dateTime={target.created_at}
                  title={formatFullDate(target.created_at)}
                >
                  {formatRelativeTime(target.created_at)}
                </time>
              </>
            )}
          </div>

          {hasSpoiler && (
            <div className="status-cw-box">
              <span>{target.spoiler_text}</span>
              <button
                type="button"
                className="status-cw-toggle"
                onClick={(e) => {
                  e.stopPropagation();
                  setCwExpanded((v) => !v);
                }}
              >
                {cwExpanded ? 'Verbergen' : 'Anzeigen'}
              </button>
            </div>
          )}

          {(!hasSpoiler || cwExpanded) && (
            <>
              <div
                className="status-content"
                dangerouslySetInnerHTML={{ __html: contentHtml }}
              />

              {target.media_attachments.length > 0 && (
                <div
                  className={`media-grid count-${Math.min(target.media_attachments.length, 4)}`}
                >
                  {target.media_attachments.slice(0, 4).map((media) => {
                    if (media.type === 'video' || media.type === 'gifv') {
                      return (
                        <video
                          key={media.id}
                          src={media.url}
                          poster={media.preview_url || undefined}
                          className="media-item"
                          controls
                          loop={media.type === 'gifv'}
                          muted={media.type === 'gifv'}
                          playsInline
                        />
                      );
                    }
                    return (
                      <a
                        key={media.id}
                        href={media.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <img
                          src={media.preview_url || media.url}
                          alt={media.description || 'Medienanhang'}
                          className="media-item"
                          loading="lazy"
                        />
                      </a>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {focal && (
            <div className="focal-meta">
              <span>{formatFullDate(target.created_at)}</span>
              <span>
                <strong>{target.reblogs_count}</strong> Boosts
              </span>
              <span>
                <strong>{target.favourites_count}</strong> Likes
              </span>
            </div>
          )}

          <div className="status-actions">
            <button
              type="button"
              className="action-btn reply"
              onClick={(e) => {
                e.stopPropagation();
                onReply(target);
              }}
              aria-label="Antworten"
              title="Antworten"
            >
              <MessageCircle size={18} />
              <span>{formatCount(target.replies_count)}</span>
            </button>

            <button
              type="button"
              className={`action-btn boost ${target.reblogged ? 'active' : ''}`}
              onClick={handleBoost}
              disabled={boosting || target.visibility === 'direct'}
              aria-label={target.reblogged ? 'Boost entfernen' : 'Boosten'}
              title={target.reblogged ? 'Boost entfernen' : 'Boosten'}
            >
              <Repeat2 size={19} />
              <span>{formatCount(target.reblogs_count)}</span>
            </button>

            <button
              type="button"
              className={`action-btn like ${target.favourited ? 'active' : ''}`}
              onClick={handleLike}
              disabled={liking}
              aria-label={target.favourited ? 'Like entfernen' : 'Liken'}
              title={target.favourited ? 'Like entfernen' : 'Liken'}
            >
              <Heart
                size={18}
                fill={target.favourited ? 'currentColor' : 'none'}
              />
              <span>{formatCount(target.favourites_count)}</span>
            </button>

            {canDelete ? (
              <button
                type="button"
                className="action-btn danger"
                onClick={(e) => {
                  e.stopPropagation();
                  void onDelete?.(target);
                }}
                aria-label="Beitrag löschen"
                title="Beitrag löschen"
              >
                <Trash2 size={17} />
              </button>
            ) : target.url ? (
              <a
                href={target.url}
                target="_blank"
                rel="noopener noreferrer"
                className="action-btn reply"
                onClick={(e) => e.stopPropagation()}
                aria-label="Original öffnen"
                title="Original öffnen"
              >
                <ExternalLink size={16} />
              </a>
            ) : (
              <span />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
