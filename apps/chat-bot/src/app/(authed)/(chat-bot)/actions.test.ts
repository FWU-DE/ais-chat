import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT } from '@shared/db/schema';
import { PersonalContextNoSourceError } from '@shared/personal-context/errors';
import { generatePersonalContext } from '@shared/personal-context/personal-context-generation-service';
import { updateUserSettings } from '@shared/users/user-settings-service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requireAuth } from '@/auth/requireAuth';

import { generatePersonalContextAction, updateUserSettingsAction } from './actions';

vi.mock('@/auth/requireAuth', () => ({ requireAuth: vi.fn() }));
vi.mock('@shared/personal-context/personal-context-generation-service', () => ({
  generatePersonalContext: vi.fn(),
}));
vi.mock('@shared/users/user-settings-service', () => ({
  updateUserSettings: vi.fn(),
}));

const user = { id: 'user-1', userRole: 'teacher', schoolIds: [] };
const federalState = { id: 'DE-BY', featureToggles: { isPersonalContextEnabled: true } };

describe('personal context actions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireAuth).mockResolvedValue({ user, federalState } as never);
  });

  describe('updateUserSettingsAction', () => {
    it('saves the settings of the logged-in user with the feature toggles of the federal state', async () => {
      const settings = {
        defaultSpeechVoice: 'voice-1',
        personalContext: { isEnabled: true, content: 'Text' },
      };
      vi.mocked(updateUserSettings).mockResolvedValue(settings);

      await expect(updateUserSettingsAction({ settings })).resolves.toEqual({
        success: true,
        value: settings,
      });
      expect(updateUserSettings).toHaveBeenCalledWith({
        userId: 'user-1',
        featureToggles: federalState.featureToggles,
        settings,
      });
    });

    it('rejects a personal context longer than 20,000 characters without saving', async () => {
      const result = await updateUserSettingsAction({
        settings: {
          personalContext: {
            isEnabled: true,
            content: 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1),
          },
        },
      });

      expect(result.success).toBe(false);
      expect(updateUserSettings).not.toHaveBeenCalled();
    });
  });

  describe('generatePersonalContextAction', () => {
    it('returns the suggestion for the logged-in user and the current text', async () => {
      vi.mocked(generatePersonalContext).mockResolvedValue('- Vorschlag');

      await expect(generatePersonalContextAction({ currentContent: '- Bisher' })).resolves.toEqual({
        success: true,
        value: '- Vorschlag',
      });
      expect(generatePersonalContext).toHaveBeenCalledWith({
        user: { id: 'user-1', userRole: 'teacher', federalState },
        currentContent: '- Bisher',
      });
    });

    it.each([
      ['PersonalContextNoSourceError', new PersonalContextNoSourceError()],
      ['TokenPointsExceededError', new TokenPointsExceededError()],
    ])('returns %s by name so the client can show the matching toast', async (name, error) => {
      vi.mocked(generatePersonalContext).mockRejectedValue(error);

      await expect(generatePersonalContextAction({ currentContent: '' })).resolves.toMatchObject({
        success: false,
        error: { name },
      });
    });

    it('rejects a current text longer than 20,000 characters without generating', async () => {
      const result = await generatePersonalContextAction({
        currentContent: 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1),
      });

      expect(result.success).toBe(false);
      expect(generatePersonalContext).not.toHaveBeenCalled();
    });
  });
});
