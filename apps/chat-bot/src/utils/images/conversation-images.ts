import { getDocumentAttachmentReference } from '@shared/document-generation/document-images';

import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import type { ChatMessage } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { isImageFile } from '@/utils/files/generic';

type ConversationImage = { id: string; generated: boolean; name?: string; localUrl?: string };
export type ConversationImages = ReadonlyMap<string, ConversationImage>;
type FileMapping = ReadonlyMap<string, readonly ConversationDownloadFile[]>;

/** Only files linked to messages still in this conversation may appear in an answer. */
export function getConversationImages({
  messages,
  fileMapping,
  previews,
  imageUrl,
}: {
  messages: Pick<ChatMessage, 'id' | 'role' | 'activitySteps'>[];
  fileMapping?: FileMapping;
  previews?: FileMapping;
  imageUrl?: (fileId: string, previewUrl?: string) => string | undefined;
}): ConversationImages {
  const images = new Map<string, ConversationImage>();
  for (const { id, role, activitySteps } of messages) {
    // A successful tool result can arrive before the file mapping is refreshed.
    if (role === 'assistant') {
      for (const step of activitySteps ?? []) {
        if (step.kind !== 'tool' || step.tool !== TOOL_NAMES.generateImage) continue;
        const fileId = step.generatedImageId;
        if (!fileId || step.failed) continue;
        const localUrl = imageUrl?.(fileId);
        // Never fall back to the authenticated route while a shared session is unavailable.
        if (imageUrl && !localUrl) continue;
        images.set(getDocumentAttachmentReference(fileId), {
          id: fileId,
          generated: true,
          localUrl,
        });
      }
    }
    for (const file of [...(fileMapping?.get(id) ?? []), ...(previews?.get(id) ?? [])]) {
      if (!file.id || !isImageFile(file.name)) continue;
      const key = getDocumentAttachmentReference(file.id);
      const previous = images.get(key);
      const localUrl = imageUrl?.(file.id, file.localUrl) ?? file.localUrl ?? previous?.localUrl;
      // Anonymous chats need a scoped URL or local preview.
      if (!fileMapping && !localUrl) continue;
      images.set(key, {
        id: file.id,
        name: file.name,
        generated: previous?.generated || file.metadata?.generatedImage === true,
        localUrl,
      });
    }
  }
  return images;
}

export function getChatImageAlt(
  alt: string | null | undefined,
  image: ConversationImage,
  generatedAlt: string,
) {
  const fallback = image.generated ? generatedAlt : image.name;
  return alt?.trim().slice(0, 200) || fallback || '';
}
