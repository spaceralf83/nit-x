import { normalizeInstanceUrl } from '../api/oauth.ts';

export const MAX_TREND_INSTANCES = 4;
export const DEFAULT_TREND_INSTANCES = [
  'https://mastodon.social',
  'https://mastodon.online',
  'https://mstdn.social',
];

const TREND_INSTANCES_STORAGE_KEY = 'nitx_trend_instances_v1';

export function normalizeTrendInstance(raw: string): string {
  const normalized = normalizeInstanceUrl(raw);
  const parsed = new URL(normalized);
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLocal) {
    throw new Error('Trending-Instanzen müssen HTTPS verwenden.');
  }
  return normalized;
}

export function addTrendInstance(instances: string[], raw: string): string[] {
  if (instances.length >= MAX_TREND_INSTANCES) {
    throw new Error(`Du kannst höchstens ${MAX_TREND_INSTANCES} Instanzen hinzufügen.`);
  }
  const normalized = normalizeTrendInstance(raw);
  const host = new URL(normalized).host.toLowerCase();
  const duplicate = instances.some(
    (instance) => new URL(instance).host.toLowerCase() === host,
  );
  if (duplicate) {
    throw new Error('Diese Instanz ist bereits in der Liste.');
  }
  return [...instances, normalized];
}

export function getTrendInstanceHost(instanceUrl: string): string {
  return new URL(instanceUrl).host;
}

export function loadTrendInstances(): string[] {
  try {
    const raw = localStorage.getItem(TREND_INSTANCES_STORAGE_KEY);
    if (raw === null) return [...DEFAULT_TREND_INSTANCES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_TREND_INSTANCES];

    const instances: string[] = [];
    for (const value of parsed) {
      if (typeof value !== 'string') continue;
      try {
        const normalized = normalizeTrendInstance(value);
        const host = new URL(normalized).host.toLowerCase();
        if (
          !instances.some(
            (instance) => new URL(instance).host.toLowerCase() === host,
          )
        ) {
          instances.push(normalized);
        }
      } catch {
        continue;
      }
      if (instances.length >= MAX_TREND_INSTANCES) break;
    }
    return instances;
  } catch {
    return [...DEFAULT_TREND_INSTANCES];
  }
}

export function saveTrendInstances(instances: string[]): void {
  try {
    localStorage.setItem(
      TREND_INSTANCES_STORAGE_KEY,
      JSON.stringify(instances.slice(0, MAX_TREND_INSTANCES)),
    );
  } catch {
    return;
  }
}
