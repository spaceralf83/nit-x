export const DIRECT_PAIRS = [
  'bgen',
  'csen',
  'deen',
  'enbg',
  'encs',
  'ende',
  'enes',
  'enet',
  'enfr',
  'enit',
  'enpt',
  'enru',
  'enuk',
  'esen',
  'eten',
  'fren',
  'iten',
  'pten',
  'ruen',
  'uken',
] as const;

const DIRECT_PAIR_SET = new Set<string>(DIRECT_PAIRS);

const STOP_WORDS: Record<string, readonly string[]> = {
  bg: ['и', 'в', 'на', 'се', 'да', 'за', 'не', 'с', 'по', 'от'],
  cs: ['a', 'je', 'se', 'na', 'že', 'to', 'pro', 'jako', 'ale', 'nebo'],
  de: ['der', 'die', 'das', 'und', 'ist', 'nicht', 'mit', 'für', 'auf', 'den', 'dem', 'ein', 'eine', 'ich', 'zu', 'im'],
  en: ['the', 'and', 'is', 'are', 'to', 'of', 'in', 'that', 'it', 'you', 'for', 'with', 'this', 'have'],
  es: ['el', 'la', 'los', 'las', 'y', 'es', 'que', 'de', 'en', 'para', 'con', 'una', 'un', 'por'],
  et: ['ja', 'et', 'see', 'on', 'ei', 'ma', 'sa', 'ta', 'me', 'te'],
  fr: ['le', 'la', 'les', 'des', 'et', 'est', 'que', 'de', 'dans', 'pour', 'avec', 'une', 'un', 'pas'],
  it: ['il', 'lo', 'la', 'i', 'gli', 'le', 'di', 'e', 'che', 'in', 'per', 'con', 'una', 'un', 'non'],
  pt: ['o', 'a', 'os', 'as', 'de', 'e', 'que', 'em', 'para', 'com', 'uma', 'um', 'não'],
  ru: ['и', 'в', 'на', 'что', 'это', 'как', 'для', 'не', 'с', 'по', 'из'],
  uk: ['і', 'в', 'на', 'що', 'це', 'як', 'для', 'не', 'з', 'по', 'из'],
};

const STOP_WORD_SETS = Object.fromEntries(
  Object.entries(STOP_WORDS).map(([language, words]) => [language, new Set(words)]),
);

export function normalizeLanguage(language?: string | null): string | null {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];
  return normalized && /^[a-z]{2}$/.test(normalized) ? normalized : null;
}

export function canTranslateBetween(from: string, to: string): boolean {
  const source = normalizeLanguage(from);
  const target = normalizeLanguage(to);
  if (!source || !target || source === target) return false;
  if (DIRECT_PAIR_SET.has(`${source}${target}`)) return true;
  return (
    source !== 'en' &&
    target !== 'en' &&
    DIRECT_PAIR_SET.has(`${source}en`) &&
    DIRECT_PAIR_SET.has(`en${target}`)
  );
}

function bestStopWordMatch(text: string, languages: readonly string[]): string | null {
  const tokens = text.toLocaleLowerCase().match(/[\p{L}]+/gu) ?? [];
  let bestLanguage: string | null = null;
  let bestScore = 0;
  let tied = false;

  for (const language of languages) {
    const words = STOP_WORD_SETS[language];
    const score = tokens.reduce((total, token) => total + (words.has(token) ? 1 : 0), 0);
    if (score > bestScore) {
      bestLanguage = language;
      bestScore = score;
      tied = false;
    } else if (score > 0 && score === bestScore) {
      tied = true;
    }
  }

  return tied ? null : bestLanguage;
}

export function detectLanguage(text: string): string | null {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return null;
  if (/[іїєґ]/i.test(normalized)) return 'uk';
  if (/[\u0400-\u04ff]/.test(normalized)) {
    return bestStopWordMatch(normalized, ['bg', 'ru', 'uk']);
  }
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(normalized)) return null;
  return bestStopWordMatch(normalized, ['cs', 'de', 'en', 'es', 'et', 'fr', 'it', 'pt']);
}

export function resolveSourceLanguage(text: string, declared?: string | null): string | null {
  return normalizeLanguage(declared) ?? detectLanguage(text);
}

export function getLanguageName(language: string): string {
  const normalized = normalizeLanguage(language) ?? language;
  try {
    return new Intl.DisplayNames(['de'], { type: 'language' }).of(normalized) ?? normalized;
  } catch {
    return normalized;
  }
}
