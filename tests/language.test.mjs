import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DIRECT_PAIRS,
  canTranslateBetween,
  detectLanguage,
  getLanguageName,
  normalizeLanguage,
  resolveSourceLanguage,
} from '../src/translation/language.ts';

test('normalizes BCP-47 language tags', () => {
  assert.equal(normalizeLanguage(' EN_us '), 'en');
  assert.equal(normalizeLanguage('de-DE'), 'de');
  assert.equal(normalizeLanguage('english'), null);
  assert.equal(normalizeLanguage(null), null);
});

test('supports direct and English-pivot language pairs', () => {
  assert.equal(canTranslateBetween('en', 'de'), true);
  assert.equal(canTranslateBetween('fr', 'de'), true);
  assert.equal(canTranslateBetween('de', 'fr'), true);
  assert.equal(canTranslateBetween('de', 'de'), false);
  assert.equal(canTranslateBetween('ja', 'de'), false);
  assert.equal(canTranslateBetween('nl', 'de'), false);
});

test('matches every direct pair in the bundled registry', () => {
  const registry = JSON.parse(
    readFileSync(new URL('../public/bergamot/registry.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(new Set(DIRECT_PAIRS), new Set(Object.keys(registry)));
  for (const pair of Object.keys(registry)) {
    assert.equal(
      canTranslateBetween(pair.slice(0, 2), pair.slice(2, 4)),
      true,
      pair,
    );
  }
});

test('prefers the declared status language', () => {
  assert.equal(resolveSourceLanguage('Das ist ein Test', 'en-US'), 'en');
});

test('detects unambiguous supported languages', () => {
  assert.equal(detectLanguage('This is the house and it is good'), 'en');
  assert.equal(detectLanguage('Das ist ein Haus und die Tür ist nicht offen'), 'de');
  assert.equal(detectLanguage('Le chat et le chien'), 'fr');
  assert.equal(detectLanguage('Это дом и это хорошо'), 'ru');
  assert.equal(detectLanguage('Це дім і це добре'), 'uk');
});

test('returns null for empty, unsupported, or uncertain text', () => {
  assert.equal(detectLanguage(''), null);
  assert.equal(detectLanguage('hello'), null);
  assert.equal(detectLanguage('你好'), null);
  assert.equal(detectLanguage('и'), null);
});

test('provides a localized language name', () => {
  assert.equal(getLanguageName('de'), 'Deutsch');
});
