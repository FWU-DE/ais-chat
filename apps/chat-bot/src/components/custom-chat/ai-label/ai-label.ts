import type { Category } from '@shared/db/schema';

/**
 * Custom chats in the historical-figures category simulate real persons and are labeled as AI.
 */
export function isAiSimulated(categories: readonly Category[] | undefined): boolean {
  return categories?.includes('historical-figures') ?? false;
}
