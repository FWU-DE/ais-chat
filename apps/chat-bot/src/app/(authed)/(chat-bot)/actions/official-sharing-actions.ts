'use server';

import { runServerAction } from '@shared/actions/run-server-action';
import type { EntityRef } from '@shared/entities/entity-types';
import {
  updateOfficialSharing,
  updateOfficialTemplateMappings,
} from '@shared/official-templates/official-template-service';

import { requireAuth } from '@/auth/requireAuth';

export async function updateOfficialSharingAction({
  entityRef,
  isGlobal,
}: {
  entityRef: EntityRef;
  isGlobal: boolean;
}) {
  const { user } = await requireAuth();
  return runServerAction(
    'updateOfficialSharingAction',
    updateOfficialSharing,
  )({
    entityRef,
    isGlobal,
    user,
  });
}

export async function updateOfficialTemplateMappingsAction({
  entityRef,
  federalStateIds,
}: {
  entityRef: EntityRef;
  federalStateIds: string[];
}) {
  const { user } = await requireAuth();
  return runServerAction(
    'updateOfficialTemplateMappingsAction',
    updateOfficialTemplateMappings,
  )({
    entityRef,
    federalStateIds,
    user,
  });
}
