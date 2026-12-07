import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const returning = vi.fn();
  const tx = {
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(() => ({ returning })) })) })),
    delete: vi.fn(() => ({ where: vi.fn(() => ({ returning })) })),
  };
  return {
    returning,
    tx,
    dbUnpublishOfficialEntitiesByUser: vi.fn(),
  };
});

vi.mock('@shared/db', () => ({
  db: { transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(mocks.tx)) },
}));
vi.mock('@shared/official-templates/db-functions', () => ({
  dbUnpublishOfficialEntitiesByUser: mocks.dbUnpublishOfficialEntitiesByUser,
}));

import { generateUUID } from '@shared/utils/uuid';

import { deleteUserPermissionEntry, updateUserPermissionEntry } from './user-permission-service';

const userId = generateUUID();
const editor = { id: generateUUID(), name: 'Admin' };

describe('user-permission-service revocation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.returning.mockResolvedValue([{ userId }]);
  });

  it.each([{ createOfficialTemplates: false }, {}])(
    'unpublishes official entities when createOfficialTemplates is revoked (%o)',
    async (permissions) => {
      await updateUserPermissionEntry(userId, { permissions, note: null }, editor);

      expect(mocks.dbUnpublishOfficialEntitiesByUser).toHaveBeenCalledWith(userId, mocks.tx);
    },
  );

  it('keeps official entities when createOfficialTemplates stays granted', async () => {
    await updateUserPermissionEntry(
      userId,
      { permissions: { createOfficialTemplates: true }, note: null },
      editor,
    );

    expect(mocks.dbUnpublishOfficialEntitiesByUser).not.toHaveBeenCalled();
  });

  it('unpublishes official entities when the permission entry is deleted', async () => {
    await deleteUserPermissionEntry(userId);

    expect(mocks.dbUnpublishOfficialEntitiesByUser).toHaveBeenCalledWith(userId, mocks.tx);
  });
});
