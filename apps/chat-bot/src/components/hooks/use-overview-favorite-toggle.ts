'use client';

import type { EntityType } from '@shared/entities/entity-types';
import type { OverviewFilter } from '@shared/overview-filter';
import { type QueryKey, useMutation } from '@tanstack/react-query';

import { applyFavoriteChange, revertFavoriteChange } from '@/components/entity-overview/utils';
import { useSetFavorite } from '@/components/hooks/use-set-favorite';

type FavoriteToggle = { entityId: string; isFavorite: boolean };

/**
 * Toggles a favorite in an overview optimistically, rolls back only the affected entity
 * if saving fails and reloads the overview lists of the entity type afterwards.
 */
export function useOverviewFavoriteToggle<T extends { id: string; isFavorite: boolean }>({
  entityType,
  activeFilter,
  queryKey,
}: {
  entityType: EntityType;
  activeFilter: OverviewFilter;
  queryKey: QueryKey;
}) {
  const setFavorite = useSetFavorite();

  const { mutateAsync } = useMutation({
    mutationFn: async ({ entityId, isFavorite }: FavoriteToggle) => {
      if (!(await setFavorite({ entityType, entityId }, isFavorite))) {
        throw new Error('Saving the favorite failed');
      }
    },
    onMutate: async ({ entityId, isFavorite }, { client }) => {
      // A load still in flight would overwrite the optimistic update.
      await client.cancelQueries({ queryKey, exact: true });
      const previousEntity = client
        .getQueryData<T[]>(queryKey)
        ?.find((entity) => entity.id === entityId);
      client.setQueryData<T[]>(
        queryKey,
        (previous) => previous && applyFavoriteChange(previous, entityId, isFavorite, activeFilter),
      );
      return { queryKey, previousEntity };
    },
    onError: (_error, _variables, result, { client }) => {
      if (!result?.previousEntity) return;
      const { previousEntity } = result;
      client.setQueryData<T[]>(
        result.queryKey,
        (previous) => previous && revertFavoriteChange(previous, previousEntity),
      );
    },
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: ['entity-overview', entityType] }),
  });

  return async (entityId: string, isFavorite: boolean) => {
    try {
      await mutateAsync({ entityId, isFavorite });
    } catch {
      // useSetFavorite already shows an error toast.
    }
  };
}
