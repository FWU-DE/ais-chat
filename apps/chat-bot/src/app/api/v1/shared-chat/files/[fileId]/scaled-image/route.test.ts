import { ForbiddenError } from '@shared/error';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifySharedChatImageAccessMock: vi.fn(),
  createScaledImageMock: vi.fn(),
}));

vi.mock('@/app/api/shared-chat/shared-chat-read-service', () => ({
  verifySharedChatImageAccess: mocks.verifySharedChatImageAccessMock,
}));
vi.mock('@/app/api/file-operations/scaled-image-service', () => ({
  createScaledImage: mocks.createScaledImageMock,
}));

import { GET } from './route';

const params = Promise.resolve({ fileId: 'file-1' });
const sharedSessionId = '14b32860-fdf5-4dbf-8db7-9c84686e8a7b';
const validQuery = `?inviteCode=invite-1&entityType=character&entityId=character-1&sharedSessionId=${sharedSessionId}&width=100&height=200`;

function buildRequest(searchParams: string) {
  return new NextRequest(
    `https://example.com/api/v1/shared-chat/files/file-1/scaled-image${searchParams}`,
  );
}

describe('GET /api/v1/shared-chat/files/[fileId]/scaled-image', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifySharedChatImageAccessMock.mockResolvedValue(undefined);
    mocks.createScaledImageMock.mockResolvedValue({
      buffer: Buffer.from('image-data'),
      contentType: 'image/png',
    });
  });

  it('validates access and returns the scaled image', async () => {
    const response = await GET(buildRequest(validQuery), { params });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(await response.text()).toBe('image-data');
    expect(mocks.verifySharedChatImageAccessMock).toHaveBeenCalledWith({
      inviteCode: 'invite-1',
      entityType: 'character',
      entityId: 'character-1',
      sharedSessionId,
      fileId: 'file-1',
      width: 100,
      height: 200,
    });
    expect(mocks.createScaledImageMock).toHaveBeenCalledWith({
      fileId: 'file-1',
      width: 100,
      height: 200,
    });
  });

  it('requests export access only for an explicit export', async () => {
    const response = await GET(buildRequest(`${validQuery}&export=true`), { params });

    expect(response.status).toBe(200);
    expect(mocks.verifySharedChatImageAccessMock).toHaveBeenCalledWith(
      expect.objectContaining({ allowExport: true, sharedSessionId, fileId: 'file-1' }),
    );
  });

  it.each(['', validQuery.replace(sharedSessionId, 'invalid')])(
    'returns 400 for invalid parameters: %s',
    async (query) => {
      const response = await GET(buildRequest(query), { params });

      expect(response.status).toBe(400);
      expect(mocks.verifySharedChatImageAccessMock).not.toHaveBeenCalled();
      expect(mocks.createScaledImageMock).not.toHaveBeenCalled();
    },
  );

  it.each(['', '&export=true'])(
    'returns 403 when shared access is rejected: %s',
    async (suffix) => {
      mocks.verifySharedChatImageAccessMock.mockRejectedValue(
        new ForbiddenError('Not authorized to access this file'),
      );

      const response = await GET(buildRequest(validQuery + suffix), { params });

      expect(response.status).toBe(403);
      expect(mocks.createScaledImageMock).not.toHaveBeenCalled();
    },
  );
});
