import { describe, expect, it } from 'vitest';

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
