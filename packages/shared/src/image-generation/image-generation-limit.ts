import { isImageGenerationLimitMissing } from '@shared/db/schema';
import { InvalidArgumentError } from '@shared/error';

/** Checks the values as they would be stored, so partial updates are covered as well. */
export function assertImageGenerationLimit(value: {
  isImageGenerationEnabled: boolean;
  imageGenerationLimit: number | null;
}) {
  if (isImageGenerationLimitMissing(value)) {
    throw new InvalidArgumentError('The image limit is required while image generation is enabled');
  }
}
