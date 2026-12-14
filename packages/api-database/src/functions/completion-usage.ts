import { and, eq, gte, sum } from 'drizzle-orm';

import { getStartOfCurrentMonth } from '../api-utils';
import { db } from '../db';
import {
  calculatePriceInCentByEmbeddingModelAndUsage,
  calculatePriceInCentByTextModelAndUsage,
  type TextTokenUsage,
} from '../llm-model';
import { completionUsageTrackingTable, llmModelTable } from '../schema';

export async function dbCreateCompletionUsage({
  apiKeyId,
  modelId,
  usage,
  costsInCent: precalculatedCostsInCent,
}: {
  apiKeyId: string;
  modelId: string;
  usage: TextTokenUsage;
  /** Only used for models that cannot be priced from token usage, such as speech. */
  costsInCent?: number;
}) {
  // Get the model to calculate costs
  const model = await db.select().from(llmModelTable).where(eq(llmModelTable.id, modelId)).limit(1);

  if (model.length === 0) {
    throw new Error(`Model not found: ${modelId}`);
  }

  const modelData = model[0]!;
  let costsInCent = 0;

  // Calculate costs based on model price metadata
  if (modelData.priceMetadata.type === 'text') {
    costsInCent = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: modelData.priceMetadata,
      usage,
    });
  } else if (modelData.priceMetadata.type === 'embedding') {
    costsInCent = calculatePriceInCentByEmbeddingModelAndUsage({
      priceMetadata: modelData.priceMetadata,
      promptTokens: usage.promptTokens,
    });
  } else if (modelData.priceMetadata.type === 'speech') {
    costsInCent = precalculatedCostsInCent ?? 0;
  }

  const insertedCompletionUsage = (
    await db
      .insert(completionUsageTrackingTable)
      .values({
        apiKeyId,
        modelId,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        costsInCent,
      })
      .returning()
  )[0];

  return insertedCompletionUsage;
}

export async function dbGetCompletionUsageCostsSinceStartOfCurrentMonth({
  apiKeyId,
}: {
  apiKeyId: string;
}) {
  const startOfMonth = getStartOfCurrentMonth();

  const completionUsage = await db
    .select({ total: sum(completionUsageTrackingTable.costsInCent) })
    .from(completionUsageTrackingTable)
    .where(
      and(
        eq(completionUsageTrackingTable.apiKeyId, apiKeyId),
        gte(completionUsageTrackingTable.createdAt, startOfMonth),
      ),
    );

  return Number(completionUsage[0]?.total || 0);
}
