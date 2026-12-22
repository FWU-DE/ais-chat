import {
  assistantUpdateSchema,
  characterUpdateSchema,
  learningScenarioUpdateSchema,
} from '@shared/db/schema';
import { describe, expect, it } from 'vitest';

import { getEditableChatSettings } from './editable-chat-settings';

describe('custom chat image limits', () => {
  it.each([false, undefined])('omits hidden settings when the flag is %s', (enabled) => {
    const settings = { name: 'Updated', imageGenerationLimit: 3 };
    expect(getEditableChatSettings(settings, { isImageGenerationEnabled: enabled })).toEqual({
      name: 'Updated',
    });
  });

  it.each([1, 5, null])('allows an explicit limit of %s when enabled', (imageGenerationLimit) => {
    const settings = { imageGenerationLimit };
    expect(getEditableChatSettings(settings, { isImageGenerationEnabled: true })).toEqual(settings);
  });

  it.each([assistantUpdateSchema, characterUpdateSchema, learningScenarioUpdateSchema])(
    'rejects invalid limits on update (schema %#)',
    (schema) => {
      expect(schema.safeParse({ id: 'id', imageGenerationLimit: 2 }).success).toBe(true);
      for (const imageGenerationLimit of [0, -1, 1.5, 2 ** 31, '2']) {
        expect(schema.safeParse({ id: 'id', imageGenerationLimit }).success).toBe(false);
      }
    },
  );
});
