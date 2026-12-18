import { deleteFilesFromS3 } from '@shared/s3';
import { expect, it, vi } from 'vitest';

import { deleteOutdatedConversations } from './cleanup-service';

vi.mock('@shared/db/functions/conversation', () => ({
  dbDeleteOutdatedConversations: async () => 0,
}));
vi.mock('@shared/db/functions/files', () => ({
  dbGetDanglingConversationFileIds: async () => [],
  dbDeleteFileAndDetachFromConversation: vi.fn(),
  dbDeleteDanglingFiles: async () => ['old-image'],
  dbGetAllS3FileKeys: async () => [],
}));
vi.mock('@shared/s3', () => ({
  deleteFilesFromS3: vi.fn(),
  listFilesFromS3: async () => ['another-project/file'],
}));

it('deletes the unlinked attachment even when the bucket-wide sweep is off', async () => {
  await deleteOutdatedConversations({ deleteUnusedS3Files: false });

  expect(deleteFilesFromS3).toHaveBeenCalledExactlyOnceWith(['message_attachments/old-image']);
});
