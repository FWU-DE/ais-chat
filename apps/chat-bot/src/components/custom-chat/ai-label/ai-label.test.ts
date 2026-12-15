import { describe, expect, it } from 'vitest';

import ar from '../../../../messages/ar.json';
import de from '../../../../messages/de.json';
import en from '../../../../messages/en.json';
import fr from '../../../../messages/fr.json';
import it_ from '../../../../messages/it.json';
import ru from '../../../../messages/ru.json';
import { SUPPORTED_LOCALES } from '../../../i18n/locales';
import { isAiSimulated } from './ai-label';

describe('isAiSimulated', () => {
  it('is true when the categories include historical figures', () => {
    expect(isAiSimulated(['writing', 'historical-figures'])).toBe(true);
  });

  it('is false when only other categories are selected', () => {
    expect(isAiSimulated(['writing', 'experts'])).toBe(false);
  });

  it('is false for an empty category list', () => {
    expect(isAiSimulated([])).toBe(false);
  });

  it('is false when no categories are set', () => {
    expect(isAiSimulated(undefined)).toBe(false);
  });
});

describe('AI text label translations', () => {
  const messagesByLocale: Record<string, unknown> = { ar, de, en, fr, it: it_, ru };

  it.each([...SUPPORTED_LOCALES])('has its own text label in %s', (locale) => {
    const messages = messagesByLocale[locale] as {
      'custom-chat'?: { 'ai-label'?: { 'ai-simulated'?: string } };
    };
    expect(messages['custom-chat']?.['ai-label']?.['ai-simulated']).toEqual(expect.any(String));
  });
});
