import { useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Heart,
  Languages,
  MessageCircle,
  Play,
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
  stripHtml,
} from '../utils/format';
import {
  isTranslationSupported,
  translateStatusHtml,
} from '../translation/bergamot';
import {
  canTranslateBetween,
  getLanguageName,
  normalizeLanguage,
  resolveSourceLanguage,
} from '../translation/language';
import { MediaModal } from './MediaModal';

interface StatusCardProps {
  status: Status;
  currentUserId: string;
  focal?: boolean;
  onReply: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark?: (status: Status) => Promise<void>;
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
  onToggleBookmark,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: StatusCardProps) {
  const isReblog = Boolean(status.reblog);
  const target = status.reblog || status;
  const [cwExpanded, setCwExpanded] = useState(false);
  const [liking, setLiking] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [bookmarking, setBookmarking] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState<number | null>(null);
  const [translated, setTranslated] = useState<{
    statusId: string;
    html: string;
  } | null>(null);
  const [translationVisible, setTranslationVisible] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState(false);

  const hasSpoiler = Boolean(target.spoiler_text?.trim());
  const displayNameHtml = sanitizeDisplayNameHtml(
    getDisplayName(target.account),
    target.account.emojis,
  );
  const contentHtml = sanitizeStatusHtml(target.content, target.emojis);
  const targetLanguage = normalizeLanguage(document.documentElement.lang) ?? 'de';
  const sourceLanguage = resolveSourceLanguage(
    stripHtml(target.content),
    target.language,
  );
  const canTranslate =
    isTranslationSupported() &&
    sourceLanguage !== null &&
    canTranslateBetween(sourceLanguage, targetLanguage);
  const translatedHtml =
    translated?.statusId === target.id ? translated.html : null;
  const showingTranslation = translationVisible && translatedHtml !== null;
  const displayedContentHtml =
    showingTranslation && translatedHtml ? translatedHtml : contentHtml;
  const translationLabel = translating
    ? 'Übersetze …'
    : showingTranslation
      ? 'Original anzeigen'
      : translatedHtml
        ? 'Übersetzung anzeigen'
        : 'Beitrag übersetzen';
  const canDelete = Boolean(onDelete && !isReblog && target.account.id === currentUserId);
  const visualMedia = target.media_attachments.filter((m) => m.type !== 'audio');
  const audioMedia = target.media_attachments.filter((m) => m.type === 'audio');

  function handleCardClick(e: React.MouseEvent) {
    if (focal) return;
    // Ignore clicks on interactive elements or links inside post content
    const el = e.target as HTMLElement;
    if (el.closest('a, button, video, audio')) return;
    onOpenThread(target);
  }

  async function handleTranslate(e: React.MouseEvent) {
    e.stopPropagation();
    if (showingTranslation) {
      setTranslationVisible(false);
      return;
    }
    if (translatedHtml) {
      setTranslationVisible(true);
      return;
    }
    if (!sourceLanguage || translating) return;

    setTranslating(true);
    setTranslationError(false);
    try {
      const result = await translateStatusHtml(
        contentHtml,
        sourceLanguage,
        targetLanguage,
      );
      setTranslated({
        statusId: target.id,
        html: sanitizeStatusHtml(result, target.emojis),
      });
      setTranslationVisible(true);
    } catch {
      setTranslationError(true);
    } finally {
      setTranslating(false);
    }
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

  async function handleBookmark(e: React.MouseEvent) {
    e.stopPropagation();
    if (bookmarking || !onToggleBookmark) return;
    setBookmarking(true);
    try {
      await onToggleBookmark(target);
    } finally {
      setBookmarking(false);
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
                lang={showingTranslation ? targetLanguage : sourceLanguage ?? undefined}
                dangerouslySetInnerHTML={{ __html: displayedContentHtml }}
              />

              {canTranslate && sourceLanguage && (
                <div className="status-translation-controls">
                  <button
                    type="button"
                    className="status-translate-button"
                    onClick={handleTranslate}
                    disabled={translating}
                    aria-pressed={showingTranslation}
                    title="Lokal im Browser mit Bergamot übersetzen"
                  >
                    <Languages size={14} aria-hidden="true" />
                    <span aria-live="polite">{translationLabel}</span>
                  </button>
                  {showingTranslation && (
                    <span className="status-translation-meta">
                      Lokal übersetzt aus {getLanguageName(sourceLanguage)}
                    </span>
                  )}
                  {translationError && (
                    <span className="status-translation-error" role="alert">
                      Übersetzung fehlgeschlagen. Beim ersten Laden werden Internet und
                      zusätzliche Sprachdaten benötigt.
                    </span>
                  )}
                </div>
              )}

              {visualMedia.length > 0 && (
                <div
                  className={`media-grid count-${Math.min(visualMedia.length, 4)}`}
                >
                  {visualMedia.slice(0, 4).map((media, idx) => {
                    const isVideo = media.type === 'video' || media.type === 'gifv';
                    const extraCount = idx === 3 && visualMedia.length > 4 ? visualMedia.length - 4 : 0;

                    return (
                      <button
                        key={media.id}
                        type="button"
                        className="media-tile"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMediaIndex(idx);
                        }}
                        aria-label={
                          isVideo
                            ? media.description
                              ? `Video öffnen: ${media.description}`
                              : 'Video im Modal öffnen'
                            : media.description
                              ? `Bild öffnen: ${media.description}`
                              : 'Bild im Modal öffnen'
                        }
                      >
                        {isVideo ? (
                          <>
                            <video
                              src={media.url}
                              poster={media.preview_url || undefined}
                              className="media-item"
                              preload="metadata"
                              autoPlay={media.type === 'gifv'}
                              loop={media.type === 'gifv'}
                              muted
                              playsInline
                            />
                            {media.type === 'video' ? (
                              <span className="media-play-badge" aria-hidden="true">
                                <Play size={22} fill="currentColor" />
                              </span>
                            ) : (
                              <span className="media-badge" aria-hidden="true">
                                GIF
                              </span>
                            )}
                          </>
                        ) : (
                          <img
                            src={media.preview_url || media.url}
                            alt={media.description || 'Medienanhang'}
                            className="media-item"
                            loading="lazy"
                          />
                        )}

                        {media.description?.trim() && media.type !== 'gifv' && (
                          <span className="media-badge" aria-hidden="true">
                            ALT
                          </span>
                        )}

                        {extraCount > 0 && (
                          <span className="media-more-overlay" aria-hidden="true">
                            +{extraCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {audioMedia.length > 0 && (
                <div className="media-audio-list">
                  {audioMedia.map((media) => (
                    <audio
                      key={media.id}
                      src={media.url}
                      controls
                      className="media-audio"
                      onClick={(e) => e.stopPropagation()}
                    />
                  ))}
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

            {onToggleBookmark && (
              <button
                type="button"
                className={`action-btn bookmark ${target.bookmarked ? 'active' : ''}`}
                onClick={handleBookmark}
                disabled={bookmarking}
                aria-label={
                  target.bookmarked ? 'Lesezeichen entfernen' : 'Als Lesezeichen speichern'
                }
                title={
                  target.bookmarked ? 'Lesezeichen entfernen' : 'Als Lesezeichen speichern'
                }
              >
                <Bookmark
                  size={18}
                  fill={target.bookmarked ? 'currentColor' : 'none'}
                />
              </button>
            )}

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

      {activeMediaIndex !== null && visualMedia.length > 0 && (
        <MediaModal
          items={visualMedia}
          initialIndex={activeMediaIndex}
          onClose={() => setActiveMediaIndex(null)}
        />
      )}
    </article>
  );
}
