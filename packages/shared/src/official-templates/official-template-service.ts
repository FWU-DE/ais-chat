import { verifySuspensionState, verifyWriteAccess } from '@shared/auth/authorization-service';
import { UserModel } from '@shared/auth/user-model';
import { db } from '@shared/db';
import { dbGetAssistantById } from '@shared/db/functions/assistants';
import { dbGetCharacterById } from '@shared/db/functions/character';
import { dbGetFederalStates } from '@shared/db/functions/federal-state';
import { dbGetLearningScenarioById } from '@shared/db/functions/learning-scenario';
import { assertEntityType, EntityRef } from '@shared/entities/entity-types';
import {
  checkParameterUUID,
  ForbiddenError,
  InvalidArgumentError,
  NotFoundError,
} from '@shared/error';
import { getUserPermissions } from '@shared/user-permissions/user-permission-service';
import z from 'zod';

import {
  dbGetEntityTemplateFederalStateIds,
  dbReplaceEntityTemplateMappings,
  dbSetEntityIsGlobal,
} from './db-functions';

export type OfficialSharingState = {
  isGlobal: boolean;
  federalStateIds: string[];
};

export type OfficialSharingEditorData = OfficialSharingState & {
  availableFederalStateIds: string[];
};

async function allowedToCreateOfficialTemplates(user: Pick<UserModel, 'id'>): Promise<boolean> {
  const permissions = await getUserPermissions(user.id);
  return permissions.createOfficialTemplates === true;
}

async function verifyAllowedToCreateOfficialTemplates(user: Pick<UserModel, 'id'>) {
  if (!(await allowedToCreateOfficialTemplates(user))) {
    throw new ForbiddenError('Not authorized to create official templates');
  }
}

async function getEntity(entityRef: EntityRef) {
  let entity;
  switch (entityRef.entityType) {
    case 'assistant':
      entity = await dbGetAssistantById({ assistantId: entityRef.entityId });
      break;
    case 'character':
      entity = await dbGetCharacterById({ characterId: entityRef.entityId });
      break;
    case 'learningScenario':
      entity = await dbGetLearningScenarioById({ learningScenarioId: entityRef.entityId });
      break;
  }
  if (!entity) {
    throw new NotFoundError(`${entityRef.entityType} not found`);
  }
  return entity;
}

async function getEntityForOfficialSharing(entityRef: EntityRef, user: Pick<UserModel, 'id'>) {
  assertEntityType(entityRef.entityType);
  checkParameterUUID(entityRef.entityId);
  const entity = await getEntity(entityRef);
  verifyWriteAccess({ item: entity, user });
  verifySuspensionState({ item: entity });
  return entity;
}

/**
 * Returns the data for the official sharing section, or null if the user may not create
 * official templates.
 */
export async function getOfficialSharingEditorData({
  entityRef,
  user,
}: {
  entityRef: EntityRef;
  user: Pick<UserModel, 'id'>;
}): Promise<OfficialSharingEditorData | null> {
  if (!(await allowedToCreateOfficialTemplates(user))) {
    return null;
  }
  assertEntityType(entityRef.entityType);
  checkParameterUUID(entityRef.entityId);
  const entity = await getEntity(entityRef);
  verifyWriteAccess({ item: entity, user });

  const [federalStateIds, federalStates] = await Promise.all([
    dbGetEntityTemplateFederalStateIds(entityRef),
    dbGetFederalStates(),
  ]);
  return {
    isGlobal: entity.isGlobal,
    federalStateIds,
    availableFederalStateIds: federalStates.map((federalState) => federalState.id),
  };
}

/**
 * Publishes an entity in place as official template, or unpublishes it.
 * Unpublishing removes all federal state mappings.
 */
export async function updateOfficialSharing({
  entityRef,
  isGlobal,
  user,
}: {
  entityRef: EntityRef;
  isGlobal: boolean;
  user: Pick<UserModel, 'id'>;
}): Promise<OfficialSharingState> {
  await verifyAllowedToCreateOfficialTemplates(user);
  const entity = await getEntityForOfficialSharing(entityRef, user);
  const parsedIsGlobal = z.boolean().parse(isGlobal);

  if (entity.isGlobal !== parsedIsGlobal) {
    await db.transaction(async (tx) => {
      await dbSetEntityIsGlobal(entityRef, parsedIsGlobal, tx);
      if (!parsedIsGlobal) {
        await dbReplaceEntityTemplateMappings(entityRef, [], tx);
      }
    });
  }

  return {
    isGlobal: parsedIsGlobal,
    federalStateIds: await dbGetEntityTemplateFederalStateIds(entityRef),
  };
}

/**
 * Replaces the federal states an official entity is visible in.
 */
export async function updateOfficialTemplateMappings({
  entityRef,
  federalStateIds,
  user,
}: {
  entityRef: EntityRef;
  federalStateIds: string[];
  user: Pick<UserModel, 'id'>;
}): Promise<OfficialSharingState> {
  await verifyAllowedToCreateOfficialTemplates(user);
  const entity = await getEntityForOfficialSharing(entityRef, user);
  if (!entity.isGlobal) {
    throw new InvalidArgumentError('Entity is not shared officially');
  }

  const uniqueIds = Array.from(new Set(z.array(z.string()).parse(federalStateIds)));
  const knownIds = new Set((await dbGetFederalStates()).map((federalState) => federalState.id));
  if (uniqueIds.some((id) => !knownIds.has(id))) {
    throw new InvalidArgumentError('Unknown federal state');
  }

  await db.transaction((tx) => dbReplaceEntityTemplateMappings(entityRef, uniqueIds, tx));

  return { isGlobal: true, federalStateIds: uniqueIds };
}
