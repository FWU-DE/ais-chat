import type { LlmModelWithSecrets } from '@ais-chat/api-database';
import { llmModelPublicSchema } from '@ais-chat/api-database/types';

type PublicLlmModel = Omit<LlmModelWithSecrets, 'setting' | 'modelConfig'> & {
  modelConfig: Pick<NonNullable<LlmModelWithSecrets['modelConfig']>, 'voices'> | null;
};

export function obscureModels(models: LlmModelWithSecrets[]): PublicLlmModel[] {
  return models.map((model) => llmModelPublicSchema.parse(model) as PublicLlmModel);
}

export type OpenAIModel = Omit<PublicLlmModel, 'id'> & {
  /** The model name, as used in the `model` field of requests. */
  id: string;
  object: 'model';
  created: number;
  owned_by: string;
};

/**
 * Converts models to the OpenAI list format. As in the OpenAI API, `id` is the model name that
 * requests use; the other public fields of the model are kept.
 */
export function toOpenAIModelList(models: LlmModelWithSecrets[]): {
  object: 'list';
  data: OpenAIModel[];
} {
  return {
    object: 'list',
    data: obscureModels(models).map((model, index) => ({
      ...model,
      id: model.name,
      object: 'model',
      created: Math.floor(model.createdAt.getTime() / 1000),
      owned_by: models[index]?.vendor ?? 'ais-chat',
    })),
  };
}
