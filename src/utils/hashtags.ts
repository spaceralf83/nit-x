import type { Status, StatusTag } from '../types/mastodon';

export interface ActiveHashtagToken {
  query: string;
  start: number;
  end: number;
}

export type HashtagMatchKind = 'exact' | 'prefix' | 'similar';

export interface RankedHashtag {
  tag: StatusTag;
  matchKind: HashtagMatchKind;
  recentUses: number;
  score: number;
}

const TAG_CHAR_RE = /[\p{L}\p{N}_-]/u;
const BOUNDARY_BEFORE_HASH_RE = /[\s([{"'„‚\n]/;

export function normalizeHashtag(raw: string): string {
  return raw
    .trim()
    .replace(/^#/, '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, '');
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[b.length];
}

export function getTagRecentUses(tag: StatusTag): number {
  if (!tag.history || tag.history.length === 0) return 0;
  return tag.history.reduce((sum, entry) => sum + (Number.parseInt(entry.uses, 10) || 0), 0);
}

export function getActiveHashtagAtCursor(
  text: string,
  cursorPos: number,
): ActiveHashtagToken | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));

  let start = safeCursor;
  while (start > 0 && TAG_CHAR_RE.test(text[start - 1])) {
    start -= 1;
  }

  if (start === 0 || text[start - 1] !== '#') {
    return null;
  }

  const hashIndex = start - 1;
  if (hashIndex > 0 && !BOUNDARY_BEFORE_HASH_RE.test(text[hashIndex - 1])) {
    return null;
  }

  let end = safeCursor;
  while (end < text.length && TAG_CHAR_RE.test(text[end])) {
    end += 1;
  }

  const query = text.slice(start, end);
  if (query.length < 1) {
    return null;
  }

  return {
    query,
    start: hashIndex,
    end,
  };
}

export function extractHashtagsFromStatuses(statuses: Status[]): StatusTag[] {
  const byKey = new Map<string, StatusTag>();

  function collect(tags?: StatusTag[]) {
    if (!tags) return;
    for (const tag of tags) {
      const key = tag.name.toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, tag);
      }
    }
  }

  for (const status of statuses) {
    collect(status.tags);
    if (status.reblog) {
      collect(status.reblog.tags);
    }
  }

  return Array.from(byKey.values());
}

export function rankSimilarHashtags(
  rawQuery: string,
  candidates: StatusTag[],
  limit = 6,
): RankedHashtag[] {
  const trimmed = rawQuery.trim().replace(/^#/, '');
  const lowerQuery = trimmed.toLowerCase();
  const normQuery = normalizeHashtag(trimmed);

  if (!normQuery) return [];

  // Deduplicate by lowercase name, preferring the entry with history or camelCase
  const deduped = new Map<string, StatusTag>();
  for (const tag of candidates) {
    const cleanName = tag.name.replace(/^#/, '');
    const key = cleanName.toLowerCase();
    if (!key) continue;
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, { ...tag, name: cleanName });
    } else {
      const existingUses = getTagRecentUses(existing);
      const nextUses = getTagRecentUses(tag);
      if (nextUses > existingUses) {
        deduped.set(key, { ...tag, name: cleanName });
      }
    }
  }

  const ranked: RankedHashtag[] = [];

  for (const tag of deduped.values()) {
    const lowerName = tag.name.toLowerCase();
    const normName = normalizeHashtag(tag.name);
    if (!normName) continue;

    const recentUses = getTagRecentUses(tag);
    const usageBoost = Math.min(25, Math.log10(recentUses + 1) * 10);

    let matchKind: HashtagMatchKind | null = null;
    let baseScore = 0;

    if (lowerName === lowerQuery || normName === normQuery) {
      matchKind = 'exact';
      baseScore = 1000;
    } else if (lowerName.startsWith(lowerQuery) || normName.startsWith(normQuery)) {
      matchKind = 'prefix';
      const lengthPenalty = Math.min(40, Math.abs(normName.length - normQuery.length) * 2);
      baseScore = 700 - lengthPenalty;
    } else if (normQuery.length >= 2 && (normName.includes(normQuery) || normQuery.includes(normName))) {
      matchKind = 'similar';
      const lengthDiff = Math.abs(normName.length - normQuery.length);
      baseScore = 480 - Math.min(80, lengthDiff * 6);
    } else if (normQuery.length >= 3) {
      const distance = levenshteinDistance(normQuery, normName);
      const maxLen = Math.max(normQuery.length, normName.length);
      const similarity = 1 - distance / maxLen;
      const maxAllowedDistance = maxLen >= 8 ? 3 : maxLen >= 5 ? 2 : 1;

      if (distance <= maxAllowedDistance || similarity >= 0.62) {
        matchKind = 'similar';
        baseScore = Math.round(similarity * 420) - distance * 20;
      }
    }

    if (matchKind) {
      ranked.push({
        tag,
        matchKind,
        recentUses,
        score: baseScore + usageBoost,
      });
    }
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.recentUses !== a.recentUses) return b.recentUses - a.recentUses;
    return a.tag.name.localeCompare(b.tag.name, 'de');
  });

  return ranked.slice(0, limit);
}
