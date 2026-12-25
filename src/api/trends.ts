import type { StatusTag } from '../types/mastodon';

export interface InstanceTrends {
  instanceUrl: string;
  tags: StatusTag[];
}

export interface TrendInstanceError {
  instanceUrl: string;
  message: string;
}

export interface TrendSource {
  instanceUrl: string;
  url: string;
  uses: number;
  accounts: number;
}

export interface AggregatedTrend {
  name: string;
  uses: number;
  accounts: number;
  sources: TrendSource[];
}

export interface AggregatedTrendsResult {
  trends: AggregatedTrend[];
  errors: TrendInstanceError[];
  fetchedAt: number;
}

function readMetric(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function getTagMetrics(tag: StatusTag): { uses: number; accounts: number } {
  return (tag.history || []).reduce(
    (totals, entry) => ({
      uses: totals.uses + readMetric(entry.uses),
      accounts: totals.accounts + readMetric(entry.accounts),
    }),
    { uses: 0, accounts: 0 },
  );
}

export function aggregateTrends(results: InstanceTrends[]): AggregatedTrend[] {
  const grouped = new Map<
    string,
    { trend: AggregatedTrend; order: number }
  >();
  let order = 0;

  for (const result of results) {
    for (const tag of result.tags) {
      const name = tag.name?.trim().replace(/^#+/, '');
      if (!name) continue;

      const key = name.toLowerCase();
      const metrics = getTagMetrics(tag);
      const source: TrendSource = {
        instanceUrl: result.instanceUrl,
        url: tag.url,
        ...metrics,
      };
      const existing = grouped.get(key);

      if (existing) {
        existing.trend.uses += metrics.uses;
        existing.trend.accounts += metrics.accounts;
        existing.trend.sources.push(source);
      } else {
        grouped.set(key, {
          trend: {
            name,
            uses: metrics.uses,
            accounts: metrics.accounts,
            sources: [source],
          },
          order,
        });
      }
      order += 1;
    }
  }

  return Array.from(grouped.values())
    .sort(
      (a, b) =>
        b.trend.uses - a.trend.uses ||
        b.trend.accounts - a.trend.accounts ||
        a.order - b.order,
    )
    .map((entry) => entry.trend);
}

async function fetchInstanceTrends(
  instanceUrl: string,
  limit: number,
  signal?: AbortSignal,
): Promise<StatusTag[]> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const params = new URLSearchParams({ limit: String(Math.min(Math.max(limit, 1), 20)) });
    const response = await fetch(`${instanceUrl}/api/v1/trends?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) {
      throw new Error('Ungültige Antwort der Instanz');
    }
    return data as StatusTag[];
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') {
    return 'Zeitüberschreitung beim Laden der Trends';
  }
  return error instanceof Error ? error.message : 'Unbekannter Fehler';
}

export async function fetchAggregatedTrends(
  instanceUrls: string[],
  signal?: AbortSignal,
  limit = 20,
): Promise<AggregatedTrendsResult> {
  const results = await Promise.all(
    instanceUrls.map(async (instanceUrl): Promise<InstanceTrends | TrendInstanceError> => {
      try {
        const tags = await fetchInstanceTrends(instanceUrl, limit, signal);
        return { instanceUrl, tags };
      } catch (error) {
        return { instanceUrl, message: getErrorMessage(error) };
      }
    }),
  );

  const successful: InstanceTrends[] = [];
  const errors: TrendInstanceError[] = [];
  for (const result of results) {
    if ('tags' in result) {
      successful.push(result);
    } else {
      errors.push(result);
    }
  }

  return {
    trends: aggregateTrends(successful),
    errors,
    fetchedAt: Date.now(),
  };
}
