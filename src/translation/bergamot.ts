import { cacheEngine, fetchModel } from './cache';
import { canTranslateBetween, normalizeLanguage } from './language';

interface TranslatorOptions {
  cacheSize?: number;
  downloadTimeout?: number;
  pivotLanguage?: string | null;
  registryUrl?: string;
}

interface TranslatorBacking {
  downloadTimeout: number;
}

interface TranslatorBackingConstructor {
  new (options: TranslatorOptions): TranslatorBacking;
}

interface TranslationResponse {
  target: { text: string };
}

interface LatencyTranslator {
  translate(request: {
    from: string;
    to: string;
    text: string;
    html: boolean;
  }): Promise<TranslationResponse>;
  delete(): Promise<void>;
}

interface LatencyTranslatorConstructor {
  new (
    options: TranslatorOptions,
    backing: TranslatorBacking,
  ): LatencyTranslator;
}

interface BergamotModule {
  TranslatorBacking: TranslatorBackingConstructor;
  LatencyOptimisedTranslator: LatencyTranslatorConstructor;
}

let translatorPromise: Promise<LatencyTranslator> | null = null;
let queue: Promise<void> = Promise.resolve();

async function createTranslator(): Promise<LatencyTranslator> {
  const base = import.meta.env.BASE_URL;
  await cacheEngine(base);
  const moduleUrl = `${base}bergamot/translator.js`;
  const bergamot = (await import(moduleUrl)) as BergamotModule;

  class CachedTranslatorBacking extends bergamot.TranslatorBacking {
    fetch(
      url: string,
      checksum?: string,
      extra?: { signal?: AbortSignal },
    ): Promise<ArrayBuffer> {
      return fetchModel(url, {
        checksum,
        signal: extra?.signal,
        timeout: this.downloadTimeout,
      });
    }
  }

  const options: TranslatorOptions = {
    cacheSize: 2 ** 14,
    downloadTimeout: 60_000,
    pivotLanguage: 'en',
    registryUrl: `${base}bergamot/registry.json`,
  };
  const backing = new CachedTranslatorBacking(options);
  return new bergamot.LatencyOptimisedTranslator(options, backing);
}

function getTranslator(): Promise<LatencyTranslator> {
  if (!translatorPromise) {
    translatorPromise = createTranslator().catch((error: unknown) => {
      translatorPromise = null;
      throw error;
    });
  }
  return translatorPromise;
}

export function isTranslationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Worker' in window &&
    'WebAssembly' in window
  );
}

export function translateStatusHtml(
  text: string,
  from: string,
  to: string,
): Promise<string> {
  const source = normalizeLanguage(from);
  const target = normalizeLanguage(to);
  if (!source || !target || !canTranslateBetween(source, target)) {
    return Promise.reject(new Error('Unsupported translation language pair'));
  }
  if (!text.trim()) {
    return Promise.reject(new Error('Cannot translate empty status content'));
  }
  if (!isTranslationSupported()) {
    return Promise.reject(new Error('Bergamot requires Workers and WebAssembly'));
  }

  const result = queue.then(async () => {
    const translator = await getTranslator();
    try {
      const response = await translator.translate({
        from: source,
        to: target,
        text,
        html: true,
      });
      if (!response.target.text.trim()) {
        throw new Error('Bergamot returned an empty translation');
      }
      return response.target.text;
    } catch (error) {
      translatorPromise = null;
      await translator.delete().catch(() => undefined);
      throw error;
    }
  });
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
