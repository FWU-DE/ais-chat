import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUserPermissions: vi.fn(),
  dbGetAssistantById: vi.fn(),
  dbGetCharacterById: vi.fn(),
  dbGetLearningScenarioById: vi.fn(),
  dbGetFederalStates: vi.fn(),
  dbGetEntityTemplateFederalStateIds: vi.fn(),
  dbReplaceEntityTemplateMappings: vi.fn(),
  dbSetEntityIsGlobal: vi.fn(),
}));

vi.mock('@shared/db', () => ({
  db: { transaction: vi.fn((callback: (tx: unknown) => unknown) => callback('tx')) },
}));
vi.mock('@shared/user-permissions/user-permission-service', () => ({
  getUserPermissions: mocks.getUserPermissions,
}));
vi.mock('@shared/db/functions/assistants', () => ({
  dbGetAssistantById: mocks.dbGetAssistantById,
}));
vi.mock('@shared/db/functions/character', () => ({
  dbGetCharacterById: mocks.dbGetCharacterById,
}));
vi.mock('@shared/db/functions/learning-scenario', () => ({
  dbGetLearningScenarioById: mocks.dbGetLearningScenarioById,
}));
vi.mock('@shared/db/functions/federal-state', () => ({
  dbGetFederalStates: mocks.dbGetFederalStates,
}));
vi.mock('./db-functions', () => ({
  dbGetEntityTemplateFederalStateIds: mocks.dbGetEntityTemplateFederalStateIds,
  dbReplaceEntityTemplateMappings: mocks.dbReplaceEntityTemplateMappings,
  dbSetEntityIsGlobal: mocks.dbSetEntityIsGlobal,
}));

import { EntityRef } from '@shared/entities/entity-types';
import { ForbiddenError, InvalidArgumentError } from '@shared/error';
import { generateUUID } from '@shared/utils/uuid';

import {
  getOfficialSharingEditorData,
  updateOfficialSharing,
  updateOfficialTemplateMappings,
} from './official-template-service';

const user = { id: generateUUID() };
const entityRef: EntityRef = { entityType: 'assistant', entityId: generateUUID() };

function buildEntity(overrides: Record<string, unknown> = {}) {
  return {
    id: entityRef.entityId,
    userId: user.id,
    isSchoolShared: false,
    isCommunityShared: false,
    isGlobal: false,
    hasLinkAccess: false,
    suspended: false,
    ...overrides,
  };
}

describe('official-template-service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserPermissions.mockResolvedValue({ createOfficialTemplates: true });
    mocks.dbGetAssistantById.mockResolvedValue(buildEntity());
    mocks.dbGetEntityTemplateFederalStateIds.mockResolvedValue([]);
    mocks.dbGetFederalStates.mockResolvedValue([{ id: 'DE-BY' }, { id: 'DE-NW' }]);
  });

  describe('getOfficialSharingEditorData', () => {
    it('returns null without the createOfficialTemplates permission', async () => {
      mocks.getUserPermissions.mockResolvedValue({});

      await expect(getOfficialSharingEditorData({ entityRef, user })).resolves.toBeNull();
      expect(mocks.dbGetAssistantById).not.toHaveBeenCalled();
    });

    it('returns the current state and all federal states for the owner', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));
      mocks.dbGetEntityTemplateFederalStateIds.mockResolvedValue(['DE-BY']);

      await expect(getOfficialSharingEditorData({ entityRef, user })).resolves.toEqual({
        isGlobal: true,
        federalStateIds: ['DE-BY'],
        availableFederalStateIds: ['DE-BY', 'DE-NW'],
      });
    });

    it('throws ForbiddenError for non-owners', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ userId: generateUUID() }));

      await expect(getOfficialSharingEditorData({ entityRef, user })).rejects.toThrow(
        ForbiddenError,
      );
    });
  });

  describe('updateOfficialSharing', () => {
    it('throws ForbiddenError without the createOfficialTemplates permission', async () => {
      mocks.getUserPermissions.mockResolvedValue({ createOfficialTemplates: false });

      await expect(updateOfficialSharing({ entityRef, isGlobal: true, user })).rejects.toThrow(
        ForbiddenError,
      );
      expect(mocks.dbSetEntityIsGlobal).not.toHaveBeenCalled();
    });

    it('throws ForbiddenError for non-owners', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ userId: generateUUID() }));

      await expect(updateOfficialSharing({ entityRef, isGlobal: true, user })).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('throws ForbiddenError for suspended entities', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ suspended: true }));

      await expect(updateOfficialSharing({ entityRef, isGlobal: true, user })).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('publishes the entity without touching mappings', async () => {
      await updateOfficialSharing({ entityRef, isGlobal: true, user });

      expect(mocks.dbSetEntityIsGlobal).toHaveBeenCalledWith(entityRef, true, 'tx');
      expect(mocks.dbReplaceEntityTemplateMappings).not.toHaveBeenCalled();
    });

    it('unpublishes the entity and removes all mappings', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));

      await updateOfficialSharing({ entityRef, isGlobal: false, user });

      expect(mocks.dbSetEntityIsGlobal).toHaveBeenCalledWith(entityRef, false, 'tx');
      expect(mocks.dbReplaceEntityTemplateMappings).toHaveBeenCalledWith(entityRef, [], 'tx');
    });

    it.each([
      ['character', mocks.dbGetCharacterById],
      ['learningScenario', mocks.dbGetLearningScenarioById],
    ] as const)('supports %s entities', async (entityType, loader) => {
      loader.mockResolvedValue(buildEntity());
      const ref: EntityRef = { entityType, entityId: generateUUID() };

      await updateOfficialSharing({ entityRef: ref, isGlobal: true, user });

      expect(mocks.dbSetEntityIsGlobal).toHaveBeenCalledWith(ref, true, 'tx');
    });
  });

  describe('updateOfficialTemplateMappings', () => {
    it('replaces the mappings with the deduplicated selection', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));

      const result = await updateOfficialTemplateMappings({
        entityRef,
        federalStateIds: ['DE-BY', 'DE-BY', 'DE-NW'],
        user,
      });

      expect(mocks.dbReplaceEntityTemplateMappings).toHaveBeenCalledWith(
        entityRef,
        ['DE-BY', 'DE-NW'],
        'tx',
      );
      expect(result).toEqual({ isGlobal: true, federalStateIds: ['DE-BY', 'DE-NW'] });
    });

    it('allows clearing all federal states', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));

      await updateOfficialTemplateMappings({ entityRef, federalStateIds: [], user });

      expect(mocks.dbReplaceEntityTemplateMappings).toHaveBeenCalledWith(entityRef, [], 'tx');
    });

    it('rejects unknown federal states', async () => {
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));

      await expect(
        updateOfficialTemplateMappings({ entityRef, federalStateIds: ['DE-XX'], user }),
      ).rejects.toThrow(InvalidArgumentError);
      expect(mocks.dbReplaceEntityTemplateMappings).not.toHaveBeenCalled();
    });

    it('rejects entities that are not shared officially', async () => {
      await expect(
        updateOfficialTemplateMappings({ entityRef, federalStateIds: ['DE-BY'], user }),
      ).rejects.toThrow(InvalidArgumentError);
    });

    it('throws ForbiddenError without the createOfficialTemplates permission', async () => {
      mocks.getUserPermissions.mockResolvedValue({});
      mocks.dbGetAssistantById.mockResolvedValue(buildEntity({ isGlobal: true }));

      await expect(
        updateOfficialTemplateMappings({ entityRef, federalStateIds: ['DE-BY'], user }),
      ).rejects.toThrow(ForbiddenError);
      expect(mocks.dbReplaceEntityTemplateMappings).not.toHaveBeenCalled();
    });
  });
});
