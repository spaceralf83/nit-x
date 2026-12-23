import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AlertTriangle, Hash, Send } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type {
  Account,
  CreateStatusPayload,
  Status,
  StatusTag,
  StatusVisibility,
} from '../types/mastodon';
import { formatCount, getDisplayName } from '../utils/format';
import {
  getActiveHashtagAtCursor,
  rankSimilarHashtags,
  type ActiveHashtagToken,
  type RankedHashtag,
} from '../utils/hashtags';

interface ComposerProps {
  client?: FediverseClient;
  currentUser: Account;
  maxCharacters?: number;
  knownHashtags?: StatusTag[];
  replyTo?: Status | null;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  constrainHeight?: boolean;
  onSubmit: (payload: CreateStatusPayload) => Promise<void>;
}

const VISIBILITY_LABELS: Record<StatusVisibility, string> = {
  public: 'Öffentlich',
  unlisted: 'Nicht gelistet',
  private: 'Nur Follower',
  direct: 'Direkt',
};

export function Composer({
  client,
  currentUser,
  maxCharacters = 500,
  knownHashtags = [],
  replyTo,
  placeholder = 'Was passiert gerade?',
  submitLabel = 'Posten',
  autoFocus = false,
  constrainHeight = false,
  onSubmit,
}: ComposerProps) {
  const initialMention =
    replyTo && replyTo.account.id !== currentUser.id ? `@${replyTo.account.acct} ` : '';
  const minHeight = replyTo ? 80 : 60;

  const [text, setText] = useState(initialMention);
  const [cursorPos, setCursorPos] = useState(initialMention.length);
  const [showCw, setShowCw] = useState(Boolean(replyTo?.spoiler_text));
  const [spoilerText, setSpoilerText] = useState(replyTo?.spoiler_text || '');
  const [visibility, setVisibility] = useState<StatusVisibility>(
    replyTo?.visibility || 'public',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [animateHeight, setAnimateHeight] = useState(false);

  // Hashtag autocomplete state
  const [remoteTags, setRemoteTags] = useState<StatusTag[]>([]);
  const [searchingTags, setSearchingTags] = useState(false);
  const [dismissedTokenKey, setDismissedTokenKey] = useState<string | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const lastMeasuredWidthRef = useRef<number>(0);

  const syncTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    const shell = shellRef.current;
    const mirror = mirrorRef.current;
    if (!textarea || !shell || !mirror) return;

    const rawMirrorHeight = Math.ceil(mirror.scrollHeight);
    const maxAllowed = constrainHeight
      ? Math.max(minHeight, Math.floor(window.innerHeight * 0.48))
      : Infinity;

    let nextHeight = Math.max(minHeight, rawMirrorHeight);
    let isCapped = false;

    if (nextHeight > maxAllowed) {
      nextHeight = maxAllowed;
      isCapped = true;
    }

    // Update the textarea height immediately without CSS transitions so the browser
    // never scrolls top lines upward while the outer shell animates smoothly.
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = isCapped ? 'auto' : 'hidden';

    if (!isCapped && textarea.scrollHeight > nextHeight) {
      nextHeight = textarea.scrollHeight;
      textarea.style.height = `${nextHeight}px`;
    }

    if (!isCapped) {
      textarea.scrollTop = 0;
    }

    shell.style.height = `${nextHeight}px`;
  }, [constrainHeight, minHeight]);

  useLayoutEffect(() => {
    syncTextareaHeight();
  }, [text, syncTextareaHeight]);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setAnimateHeight(true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    lastMeasuredWidthRef.current = shell.clientWidth;

    const handleWindowResize = () => {
      if (constrainHeight) {
        syncTextareaHeight();
      }
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth !== lastMeasuredWidthRef.current) {
          lastMeasuredWidthRef.current = nextWidth;
          syncTextareaHeight();
        }
      });
      observer.observe(shell);
    }

    window.addEventListener('resize', handleWindowResize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [constrainHeight, syncTextareaHeight]);

  const activeToken: ActiveHashtagToken | null = useMemo(
    () => getActiveHashtagAtCursor(text, cursorPos),
    [text, cursorPos],
  );

  const activeTokenKey = activeToken ? `${activeToken.start}:${activeToken.query}` : null;
  const isDismissed = activeTokenKey !== null && dismissedTokenKey === activeTokenKey;

  // Query server for similar existing hashtags when user types a hashtag
  useEffect(() => {
    if (!client || !activeToken || isDismissed) {
      return;
    }

    const query = activeToken.query;
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setSearchingTags(true);
      try {
        const primary = await client.searchHashtags(query, 10);
        if (cancelled) return;

        let combined = primary;
        // If user typed a longer tag with few direct hits (e.g. slight variation/typo),
        // also query a shorter prefix so similar existing hashtags are discovered.
        if (query.length >= 4 && primary.length < 3) {
          const prefix = query.slice(0, 3);
          try {
            const broader = await client.searchHashtags(prefix, 10);
            if (!cancelled && broader.length > 0) {
              combined = [...primary, ...broader];
            }
          } catch {
            // Non-fatal fallback
          }
        }

        if (!cancelled) {
          setRemoteTags(combined);
        }
      } catch {
        if (!cancelled) {
          setRemoteTags([]);
        }
      } finally {
        if (!cancelled) {
          setSearchingTags(false);
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, activeToken, isDismissed]);

  const suggestions: RankedHashtag[] = useMemo(() => {
    if (!activeToken || isDismissed) return [];
    const candidates = [...remoteTags, ...knownHashtags];
    return rankSimilarHashtags(activeToken.query, candidates, 6);
  }, [activeToken, isDismissed, remoteTags, knownHashtags]);

  const safeHighlightIndex =
    suggestions.length > 0 ? Math.min(highlightedIndex, suggestions.length - 1) : 0;

  const showSuggestionsPopover =
    Boolean(activeToken) && !isDismissed && (suggestions.length > 0 || searchingTags);

  const totalLength = text.length + (showCw ? spoilerText.length : 0);
  const remaining = maxCharacters - totalLength;
  const isOver = remaining < 0;
  const isEmpty = text.trim().length === 0;

  function applyHashtagSuggestion(tag: StatusTag) {
    if (!activeToken) return;
    const before = text.slice(0, activeToken.start);
    const after = text.slice(activeToken.end);
    const needsSpace = after.length === 0 || !/^\s/.test(after);
    const insertion = `#${tag.name}${needsSpace ? ' ' : ''}`;
    const nextText = `${before}${insertion}${after}`;
    const nextCursor = before.length + insertion.length;

    setText(nextText);
    setCursorPos(nextCursor);
    setDismissedTokenKey(null);
    setHighlightedIndex(0);

    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  async function submitPost() {
    if (isEmpty || isOver || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        status: text.trim(),
        in_reply_to_id: replyTo?.id,
        visibility,
        spoiler_text: showCw && spoilerText.trim() ? spoilerText.trim() : undefined,
        sensitive: showCw && spoilerText.trim().length > 0,
      });
      setText(replyTo ? initialMention : '');
      setCursorPos(replyTo ? initialMention.length : 0);
      setRemoteTags([]);
      setDismissedTokenKey(null);
      if (!replyTo) {
        setSpoilerText('');
        setShowCw(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Post konnte nicht gesendet werden.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPost();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (showSuggestionsPopover && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        applyHashtagSuggestion(suggestions[safeHighlightIndex].tag);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        applyHashtagSuggestion(suggestions[safeHighlightIndex].tag);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDismissedTokenKey(activeTokenKey);
        return;
      }
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void submitPost();
    }
  }

  function syncCursorFromElement(el: HTMLTextAreaElement) {
    setCursorPos(el.selectionStart ?? el.value.length);
  }

  return (
    <form className="composer" onSubmit={handleFormSubmit}>
      <img
        src={currentUser.avatar}
        alt={getDisplayName(currentUser)}
        className="avatar"
      />
      <div className="composer-body">
        {replyTo && (
          <div className="composer-reply-hint">
            Antwort an <strong>@{replyTo.account.acct}</strong>
          </div>
        )}

        {showCw && (
          <input
            type="text"
            className="composer-cw-input"
            placeholder="Inhaltswarnung / Thema (optional)…"
            value={spoilerText}
            onChange={(e) => setSpoilerText(e.target.value)}
          />
        )}

        <div className="composer-input-wrap">
          <div
            ref={shellRef}
            className={`composer-textarea-shell ${animateHeight ? 'is-animated' : ''}`}
            onScroll={(e) => {
              e.currentTarget.scrollTop = 0;
            }}
          >
            <textarea
              ref={textareaRef}
              className="composer-textarea"
              placeholder={placeholder}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setCursorPos(e.target.selectionStart ?? e.target.value.length);
                setDismissedTokenKey(null);
                setHighlightedIndex(0);
              }}
              onClick={(e) => syncCursorFromElement(e.currentTarget)}
              onKeyUp={(e) => syncCursorFromElement(e.currentTarget)}
              onKeyDown={handleKeyDown}
              rows={replyTo ? 3 : 2}
              autoFocus={autoFocus}
              aria-label={replyTo ? 'Antwort verfassen' : 'Neuen Beitrag verfassen'}
              aria-autocomplete={showSuggestionsPopover ? 'list' : 'none'}
              aria-expanded={showSuggestionsPopover}
            />
          </div>

          <div
            ref={mirrorRef}
            className="composer-textarea-mirror"
            aria-hidden="true"
          >
            {text ? `${text}\u200b` : '\u200b'}
          </div>

          {showSuggestionsPopover && (
            <div
              className="hashtag-suggestions"
              role="listbox"
              aria-label="Ähnliche vorhandene Hashtags"
            >
              <div className="hashtag-suggestions-header">
                <span className="hashtag-suggestions-title">
                  <Hash size={13} />
                  <span>Ähnliche vorhandene Hashtags</span>
                </span>
                {searchingTags && (
                  <span
                    className="spinner"
                    style={{ width: 13, height: 13, borderWidth: 2 }}
                    aria-label="Suche Hashtags"
                  />
                )}
              </div>

              {suggestions.length === 0 ? (
                <div className="hashtag-suggestion-empty">Suche passende Hashtags…</div>
              ) : (
                suggestions.map((item, idx) => (
                  <button
                    key={item.tag.name.toLowerCase()}
                    type="button"
                    role="option"
                    aria-selected={idx === safeHighlightIndex}
                    className={`hashtag-suggestion-item ${
                      idx === safeHighlightIndex ? 'active' : ''
                    }`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyHashtagSuggestion(item.tag);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                  >
                    <div className="hashtag-suggestion-main">
                      <span className="hashtag-suggestion-name">#{item.tag.name}</span>
                      {item.recentUses > 0 && (
                        <span className="hashtag-suggestion-meta">
                          {formatCount(item.recentUses)} Beiträge
                        </span>
                      )}
                    </div>
                    <span className={`hashtag-match-badge ${item.matchKind}`}>
                      {item.matchKind === 'exact'
                        ? 'Vorhanden'
                        : item.matchKind === 'prefix'
                          ? 'Vorschlag'
                          : 'Ähnlich'}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="composer-toolbar">
          <div className="composer-tools-left">
            <button
              type="button"
              className={`composer-tool-btn ${showCw ? 'active' : ''}`}
              onClick={() => setShowCw((v) => !v)}
              title="Inhaltswarnung (CW) hinzufügen"
            >
              <AlertTriangle size={15} />
              <span>CW</span>
            </button>

            <select
              className="visibility-select"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as StatusVisibility)}
              aria-label="Sichtbarkeit"
            >
              {(Object.keys(VISIBILITY_LABELS) as StatusVisibility[]).map((vis) => (
                <option key={vis} value={vis}>
                  {VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
          </div>

          <div className="composer-tools-right">
            <span
              className={`char-counter ${isOver ? 'over' : remaining <= 40 ? 'warn' : ''}`}
              aria-live="polite"
            >
              {remaining}
            </span>
            <button
              type="submit"
              className="btn-primary"
              disabled={isEmpty || isOver || submitting}
            >
              {submitting ? (
                <span className="spinner" style={{ width: 15, height: 15, borderWidth: 2 }} />
              ) : (
                <>
                  <Send size={14} />
                  <span>{submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
