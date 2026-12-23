import { Counter, metrics } from '@opentelemetry/api';

const METRIC_NAMES = {
  PERSONAL_CONTEXT_GENERATION: 'personal_context_generation_total',
} as const;

const METRIC_DESCRIPTIONS = {
  PERSONAL_CONTEXT_GENERATION:
    'Total number of personal context generations that called the model, by status',
} as const;

const meter = metrics.getMeter('ais-chat.personal-context', '0.1.0');

const personalContextGenerationCounter: Counter = meter.createCounter(
  METRIC_NAMES.PERSONAL_CONTEXT_GENERATION,
  {
    description: METRIC_DESCRIPTIONS.PERSONAL_CONTEXT_GENERATION,
    unit: '1',
  },
);

export type PersonalContextGenerationStatus = 'success' | 'error';

/**
 * Counts one personal context generation that called the model. The status is the result of the
 * generation, not of saving it. Attributes must never contain user data.
 */
export function incrementPersonalContextGenerationCounter(
  status: PersonalContextGenerationStatus,
): void {
  personalContextGenerationCounter.add(1, { status });
}
