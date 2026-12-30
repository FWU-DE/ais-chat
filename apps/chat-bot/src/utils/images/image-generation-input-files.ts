import { ImageGenerationInputImage } from '@ais-chat/ai-core/images/types';
import type { LlmModel } from '@ais-chat/api-database';
import { dbGetFilesInIds } from '@shared/db/functions/files';
import { InvalidArgumentError, NotFoundError } from '@shared/error';
import { getFileFromS3 } from '@shared/s3';

import { verifySharedChatFileAccess } from '@/app/api/shared-chat/shared-chat-file-service';
import { IMAGE_GENERATION_INPUT_LIMIT } from '@/configuration-text-inputs/const';
import { getImageContentType, streamToBuffer } from '@/utils/files/image-data';

export function validateInputFiles({
  model,
  inputFileIds,
}: {
  model: Pick<LlmModel, 'supportedImageFormats'>;
  inputFileIds: string[];
}) {
  const modelSupportsImageInput = (model.supportedImageFormats?.length ?? 0) > 0;
  if (inputFileIds.length > 0 && !modelSupportsImageInput) {
    throw new InvalidArgumentError('The image model does not support reference images.');
  }

  if (inputFileIds.length > IMAGE_GENERATION_INPUT_LIMIT) {
    throw new InvalidArgumentError(
      `At most ${IMAGE_GENERATION_INPUT_LIMIT} reference images are allowed.`,
    );
  }
}

/** Files of a shared chat have no user; the session owns them instead. */
export type InputImageOwner = { userId: string } | { sharedSessionId: string };

export async function fetchInputImages(
  params: { inputFileIds: string[] } & InputImageOwner,
): Promise<ImageGenerationInputImage[]> {
  const { inputFileIds } = params;
  if (inputFileIds.length === 0) return [];

  const records = await dbGetFilesInIds(inputFileIds);
  const recordsById = new Map(records.map((file) => [file.id, file]));

  if ('sharedSessionId' in params) {
    if (inputFileIds.some((fileId) => !recordsById.has(fileId))) {
      throw new NotFoundError('Input file not found');
    }
    await verifySharedChatFileAccess(records, params.sharedSessionId);
  }

  return Promise.all(
    inputFileIds.map(async (fileId) => {
      const record = recordsById.get(fileId);

      if (!record || ('userId' in params && record.userId !== params.userId)) {
        throw new NotFoundError(`Input file not found or not owned by user: ${fileId}`);
      }

      const mimeType = getImageContentType(record.type);
      if (!mimeType.startsWith('image/')) {
        throw new Error(`Input file is not an image: ${fileId}`);
      }

      const stream = await getFileFromS3(`message_attachments/${fileId}`);
      const data = await streamToBuffer(stream);

      return {
        data,
        mimeType,
        filename: record.name,
      };
    }),
  );
}
