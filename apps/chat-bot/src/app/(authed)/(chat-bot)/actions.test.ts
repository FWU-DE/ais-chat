import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT } from '@shared/db/schema';
import { PersonalContextNoSourceError } from '@shared/personal-context/errors';
import { generatePersonalContext } from '@shared/personal-context/personal-context-generation-service';
import { updateUserSettings } from '@shared/users/user-settings-service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requireAuth } from '@/auth/requireAuth';
import { userHasCompletedTraining } from '@/auth/utils';

import { generatePersonalContextAction, updateUserSettingsAction } from './actions';

vi.mock('@/auth/requireAuth', () => ({ requireAuth: vi.fn() }));
vi.mock('@/auth/utils', () => ({ userHasCompletedTraining: vi.fn() }));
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
    vi.mocked(userHasCompletedTraining).mockResolvedValue(true);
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

      await expect(generatePersonalContextAction({ content: '- Bisher' })).resolves.toEqual({
        success: true,
        value: '- Vorschlag',
      });
      expect(generatePersonalContext).toHaveBeenCalledWith({
        user: {
          id: 'user-1',
          userRole: 'teacher',
          federalState,
          federalStateName: 'Bayern (Freistaat)',
        },
        currentContent: '- Bisher',
      });
    });

    it.each([
      ['PersonalContextNoSourceError', new PersonalContextNoSourceError()],
      ['TokenPointsExceededError', new TokenPointsExceededError()],
    ])('returns %s by name so the client can show the matching toast', async (name, error) => {
      vi.mocked(generatePersonalContext).mockRejectedValue(error);

      await expect(generatePersonalContextAction({ content: '' })).resolves.toMatchObject({
        success: false,
        error: { name },
      });
    });

    it('rejects without a model call when the required training is missing', async () => {
      vi.mocked(requireAuth).mockResolvedValue({
        user,
        federalState: { ...federalState, mandatoryCertificationTeacher: true },
      } as never);
      vi.mocked(userHasCompletedTraining).mockResolvedValue(false);

      await expect(generatePersonalContextAction({ content: '- Bisher' })).resolves.toMatchObject({
        success: false,
        error: { name: 'ForbiddenError' },
      });
      expect(generatePersonalContext).not.toHaveBeenCalled();
    });

    it('generates when the required training is completed', async () => {
      vi.mocked(requireAuth).mockResolvedValue({
        user,
        federalState: { ...federalState, mandatoryCertificationTeacher: true },
      } as never);
      vi.mocked(generatePersonalContext).mockResolvedValue('- Vorschlag');

      await expect(generatePersonalContextAction({ content: '- Bisher' })).resolves.toMatchObject({
        success: true,
      });
    });

    it('rejects a current text longer than 20,000 characters without generating', async () => {
      const result = await generatePersonalContextAction({
        content: 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1),
      });

      expect(result.success).toBe(false);
      expect(generatePersonalContext).not.toHaveBeenCalled();
    });
  });
});
