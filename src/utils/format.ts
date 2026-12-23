import DOMPurify from 'dompurify';
import type { Account, CustomEmoji } from '../types/mastodon';

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - date.getTime()) / 1000));

  if (diffSec < 45) return 'Jetzt';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} Min.`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} Std.`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} T.`;

  return date.toLocaleDateString('de-DE', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatFullDate(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCount(count: number): string {
  if (!count) return '';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace('.', ',')} Mio.`;
  }
  if (count >= 10_000) {
    return `${(count / 1_000).toFixed(1).replace('.', ',')} Tsd.`;
  }
  if (count >= 1_000) {
    return count.toLocaleString('de-DE');
  }
  return String(count);
}

export function getDisplayName(account: Account): string {
  return account.display_name?.trim() || account.username;
}

export function formatHandle(account: Account, instanceHost?: string): string {
  if (account.acct.includes('@')) {
    return `@${account.acct}`;
  }
  if (instanceHost) {
    return `@${account.acct}@${instanceHost}`;
  }
  return `@${account.acct}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function replaceCustomEmojis(text: string, emojis?: CustomEmoji[]): string {
  if (!emojis || emojis.length === 0) return text;
  let result = text;
  for (const emoji of emojis) {
    const safeUrl = DOMPurify.sanitize(emoji.url);
    const pattern = new RegExp(`:${escapeRegExp(emoji.shortcode)}:`, 'g');
    result = result.replace(
      pattern,
      `<img src="${safeUrl}" alt=":${emoji.shortcode}:" title=":${emoji.shortcode}:" class="custom-emoji" loading="lazy" />`,
    );
  }
  return result;
}

export function sanitizeStatusHtml(html: string, emojis?: CustomEmoji[]): string {
  const withEmojis = replaceCustomEmojis(html, emojis);
  const clean = DOMPurify.sanitize(withEmojis, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'a',
      'span',
      'strong',
      'b',
      'em',
      'i',
      'code',
      'pre',
      'blockquote',
      'ul',
      'ol',
      'li',
      'del',
      'img',
    ],
    ALLOWED_ATTR: ['href', 'class', 'rel', 'target', 'src', 'alt', 'title', 'loading'],
  });

  // Ensure external links open safely in a new tab
  return clean.replace(
    /<a\s+([^>]*href=)/gi,
    '<a target="_blank" rel="noopener noreferrer" $1',
  );
}

export function sanitizeDisplayNameHtml(name: string, emojis?: CustomEmoji[]): string {
  const escaped = name
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return DOMPurify.sanitize(replaceCustomEmojis(escaped, emojis), {
    ALLOWED_TAGS: ['img'],
    ALLOWED_ATTR: ['src', 'alt', 'title', 'class', 'loading'],
  });
}

export function stripHtml(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = DOMPurify.sanitize(html);
  return div.textContent || div.innerText || '';
}
