export { getImageContentType } from '@shared/utils/image-content-type';

export async function streamToBase64(stream: NodeJS.ReadableStream): Promise<string> {
  const buffer = await streamToBuffer(stream);
  return buffer.toString('base64');
}

export async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(
      Buffer.isBuffer(chunk)
        ? chunk
        : typeof chunk === 'string'
          ? Buffer.from(chunk)
          : Buffer.from(chunk as Uint8Array),
    );
  }

  return Buffer.concat(chunks);
}
