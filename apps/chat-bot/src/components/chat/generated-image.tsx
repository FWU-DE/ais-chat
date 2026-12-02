import type { ConversationGeneratedImage } from '@shared/db/schema';
import Image from 'next/image';

export function GeneratedImage({ image }: { image: ConversationGeneratedImage }) {
  return (
    <Image
      src={`/api/files/${encodeURIComponent(image.fileId)}/scaled-image?width=768&height=768`}
      alt={image.altText}
      width={768}
      height={768}
      loading="eager"
      unoptimized
      className="my-3 h-auto max-h-[70vh] max-w-full rounded-lg object-contain"
    />
  );
}
