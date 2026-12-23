import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import type { MediaAttachment } from '../types/mastodon';

interface MediaModalProps {
  items: MediaAttachment[];
  initialIndex: number;
  onClose: () => void;
}

export function MediaModal({ items, initialIndex, onClose }: MediaModalProps) {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, items.length - 1)),
  );
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const safeIndex = Math.max(0, Math.min(currentIndex, items.length - 1));
  const activeMedia = items[safeIndex];
  const hasMultiple = items.length > 1;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        e.preventDefault();
        setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        e.preventDefault();
        setCurrentIndex((prev) => (prev + 1) % items.length);
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [items.length, onClose]);

  if (!activeMedia) return null;

  const isVideo = activeMedia.type === 'video' || activeMedia.type === 'gifv';

  function showPrevious() {
    setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
  }

  function showNext() {
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (!hasMultiple || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (!hasMultiple || !touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        showNext();
      } else {
        showPrevious();
      }
    }
  }

  return createPortal(
    <div
      className="media-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Medienansicht"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="media-modal-topbar" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="media-modal-btn"
          onClick={onClose}
          aria-label="Schließen"
          title="Schließen (Esc)"
        >
          <X size={20} />
        </button>

        {hasMultiple && (
          <span className="media-modal-counter" aria-live="polite">
            {safeIndex + 1} / {items.length}
          </span>
        )}

        <a
          href={activeMedia.url}
          target="_blank"
          rel="noopener noreferrer"
          className="media-modal-btn"
          aria-label="Original in neuem Tab öffnen"
          title="Original öffnen"
        >
          <ExternalLink size={18} />
        </a>
      </div>

      <div
        className="media-modal-stage"
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        {hasMultiple && (
          <button
            type="button"
            className="media-modal-nav prev"
            onClick={(e) => {
              e.stopPropagation();
              showPrevious();
            }}
            aria-label="Vorheriges Medium"
            title="Zurück"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        <div className="media-modal-content" onClick={(e) => e.stopPropagation()}>
          {isVideo ? (
            <video
              key={activeMedia.id}
              src={activeMedia.url}
              poster={activeMedia.preview_url || undefined}
              className="media-modal-video"
              controls
              autoPlay
              loop={activeMedia.type === 'gifv'}
              muted={activeMedia.type === 'gifv'}
              playsInline
            />
          ) : (
            <img
              key={activeMedia.id}
              src={activeMedia.url}
              alt={activeMedia.description || 'Medienanhang'}
              className="media-modal-img"
            />
          )}
        </div>

        {hasMultiple && (
          <button
            type="button"
            className="media-modal-nav next"
            onClick={(e) => {
              e.stopPropagation();
              showNext();
            }}
            aria-label="Nächstes Medium"
            title="Weiter"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      {activeMedia.description?.trim() && (
        <div className="media-modal-caption" onClick={(e) => e.stopPropagation()}>
          <span className="media-modal-alt-pill">ALT</span>
          <p className="media-modal-caption-text">{activeMedia.description}</p>
        </div>
      )}
    </div>,
    document.body,
  );
}
