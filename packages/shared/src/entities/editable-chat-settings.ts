import type { FederalStateFeatureToggles } from '@shared/db/schema';

// Omit unavailable settings from updates so that editing other fields preserves their values.
export function getEditableChatSettings<T extends { imageGenerationLimit?: number | null }>(
  settings: T,
  featureToggles: Pick<FederalStateFeatureToggles, 'isImageGenerationEnabled'>,
) {
  const { imageGenerationLimit, ...otherSettings } = settings;
  return featureToggles.isImageGenerationEnabled && imageGenerationLimit !== undefined
    ? settings
    : otherSettings;
}
