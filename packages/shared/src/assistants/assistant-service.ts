import { computeBlobHash } from '@ais-chat/shared-core/crypto/blob-hash';
import {
  filterCommunitySharedByAssociatedSchool,
  filterReadableCustomChats,
  verifyReadAccess,
  verifySuspensionState,
  verifyWriteAccess,
} from '@shared/auth/authorization-service';
import { UserModel } from '@shared/auth/user-model';
import { verifyCommunitySharingInactive } from '@shared/community-templates/community-template-service';
import {
  getConversation,
  getConversationMessages,
} from '@shared/conversation/conversation-service';
import { db } from '@shared/db';
import {
  dbDeleteAssistantByIdAndUser,
  dbGetAssistantById,
  dbGetAssistantByIdForConversation,
  dbGetAssistantsByUserFavorite,
  dbGetAssistantsByUserId,
  dbGetCommunityGpts,
  dbGetGlobalGpts,
  dbGetGptsByAssociatedSchools,
  dbInsertAssistantFileMapping,
} from '@shared/db/functions/assistants';
import {
  dbDeleteFileIfUnreferenced,
  dbGetFileForAssistant,
  dbGetRelatedAssistantFiles,
  dbVerifyFileOwner,
} from '@shared/db/functions/files';
import { dbIsUserFavorite } from '@shared/db/functions/user-favorites';
import {
  AssistantFileMapping,
  AssistantSelectModel,
  assistantTable,
  assistantUpdateSchema,
  FileModel,
} from '@shared/db/schema';
import { checkParameterUUID, ForbiddenError, NotFoundError } from '@shared/error';
import {
  deleteAvatarPicture,
  deleteMessageAttachments,
  getAvatarPictureUrl,
} from '@shared/files/fileService';
import { OverviewFilter } from '@shared/overview-filter';
import { deleteFileFromS3, getReadOnlySignedUrl, uploadFileToS3 } from '@shared/s3';
import { ONE_HOUR } from '@shared/s3/const';
import { copyAssistant, copyRelatedTemplateFiles } from '@shared/templates/template-service';
import { getUserSettings } from '@shared/users/user-settings-service';
import { uniqueById } from '@shared/utils/arrays';
import { buildAssistantPictureKey } from '@shared/utils/picture-key';
import {
  getChangedKeys,
  getPreservedUpdatedAtForExemptedKeys,
} from '@shared/utils/preserve-updated-at';
import { generateUUID } from '@shared/utils/uuid';
import { and, eq } from 'drizzle-orm';
import z from 'zod';

function buildAvatarFilename(hash: string) {
  return `avatar_${hash}`;
}

/**
 * Loads assistant for editing or viewing in the frontend.
 * Throws if the user is not authorized to access the assistant:
 * - NotFound if the assistant does not exist
 * - Forbidden if the assistant is private and the user is not the owner
 * - Forbidden if the assistant is school-level and the user is not in the same school (and not the owner)
 *
 * Link sharing bypass: If `hasLinkAccess` is true, access checks are skipped
 * and any authenticated user can view the assistant. Note that link sharing
 * only grants read-only access - editing is still restricted to the owner.
 */
export async function getAssistantByUser({
  assistantId,
  user,
}: {
  assistantId: string;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}): Promise<{
  assistant: AssistantSelectModel;
  fileMappings: FileModel[];
  pictureUrl: string | undefined;
  isFavorite: boolean;
}> {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyReadAccess({
    item: assistant,
    user,
  });

  const [fileMappings, pictureUrl, isFavorite] = await Promise.all([
    dbGetRelatedAssistantFiles(assistantId),
    getAvatarPictureUrl(assistant.pictureId),
    dbIsUserFavorite({
      userId: user.id,
      entityRef: { entityType: 'assistant', entityId: assistantId },
    }),
  ]);

  return { assistant, fileMappings, pictureUrl, isFavorite };
}

/**
 * User starts a new chat with a custom gpt.
 * Conversation starts with the first message.
 * Throws NotFoundError if the custom gpt does not exist.
 * Throws ForbiddenError if the user is not authorized to use the custom gpt.
 *
 * Link sharing bypass: If `hasLinkAccess` is true, access checks are skipped
 * and any authenticated user can use the custom gpt for chat.
 */
export async function getAssistantForNewChat({
  assistantId,
  user,
}: {
  assistantId: string;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyReadAccess({
    item: assistant,
    user,
  });

  return assistant;
}

export async function getAssistantForExistingConversation({
  assistantId,
  conversationId,
  user,
}: {
  assistantId: string;
  conversationId: string;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}) {
  checkParameterUUID(assistantId, conversationId);
  const assistant = await dbGetAssistantByIdForConversation({
    assistantId,
    conversationId,
    userId: user.id,
  });
  if (!assistant) throw new NotFoundError('Assistant not found');
  verifyReadAccess({ item: assistant, user });

  return assistant;
}

/**
 * Returns an existing conversation along with its messages and the associated custom gpt.
 * Throws NotFoundError if the custom gpt does not exist.
 * Throws NotFoundError if the conversation does not exist.
 * Throws ForbiddenError if the user is not the owner of the conversation.
 */
export async function getConversationWithMessagesAndAssistant({
  conversationId,
  assistantId,
  userId,
}: {
  conversationId: string;
  assistantId: string;
  userId: string;
}) {
  checkParameterUUID(assistantId, conversationId);
  const [assistant, conversation, messages] = await Promise.all([
    dbGetAssistantByIdForConversation({ assistantId, conversationId, userId }),
    getConversation({ conversationId, userId }),
    getConversationMessages({ conversationId, userId }),
  ]);

  if (!assistant || conversation.assistantId !== assistantId) {
    throw new NotFoundError('Conversation not found');
  }

  return { assistant, conversation, messages };
}

/**
 * Returns a list of custom gpts for the user based on
 * userId, schools associated with the user, federalStateId and access level.
 */
export async function getAssistantsByOverviewFilter({
  filter,
  user,
}: {
  filter: OverviewFilter;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}): Promise<AssistantSelectModel[]> {
  let assistants: AssistantSelectModel[];

  switch (filter) {
    case 'all': {
      const [ownAssistants, schoolAssistants, communityAssistants, globalAssistants] =
        await Promise.all([
          dbGetAssistantsByUserId({ user }),
          dbGetGptsByAssociatedSchools({ user }),
          dbGetCommunityGpts(),
          dbGetGlobalGpts({ user }),
        ]);
      // An assistant can match several sharing queries, e.g. school-shared and community-shared
      assistants = uniqueById([
        ...ownAssistants,
        ...schoolAssistants,
        ...communityAssistants,
        ...globalAssistants,
      ]);
      break;
    }
    case 'mine':
      assistants = await dbGetAssistantsByUserId({ user });
      break;
    case 'official':
      assistants = await dbGetGlobalGpts({ user });
      break;
    case 'community':
      assistants = await dbGetCommunityGpts();
      break;
    case 'school': {
      const [schoolAssistants, communityAssistants] = await Promise.all([
        dbGetGptsByAssociatedSchools({ user }),
        dbGetCommunityGpts(),
      ]);
      assistants = uniqueById([
        ...schoolAssistants,
        ...filterCommunitySharedByAssociatedSchool({ items: communityAssistants, user }),
      ]);
      break;
    }
    case 'favorites': {
      assistants = await dbGetAssistantsByUserFavorite({ user });
      break;
    }
    default:
      return [];
  }

  return filterReadableCustomChats({ items: assistants, user });
}

/**
 * User creates a new assistant.
 * If a templateId is provided, the new assistant is created by copying the template.
 * Throws if the user is not a teacher.
 */
export async function createNewAssistant({
  templateId,
  user,
  duplicateAssistantName,
}: {
  templateId?: string;
  user: UserModel;
  duplicateAssistantName?: string;
}) {
  if (user.userRole !== 'teacher') throw new ForbiddenError('Not authorized to create assistant');

  if (templateId !== undefined) {
    const sourceAssistant = await dbGetAssistantById({ assistantId: templateId });
    verifyReadAccess({
      item: sourceAssistant,
      user,
    });
    verifySuspensionState({ item: sourceAssistant });

    const insertedAssistant = await copyAssistant(templateId, false, user, duplicateAssistantName);

    await copyRelatedTemplateFiles('assistant', templateId, insertedAssistant.id, user.id);
    return insertedAssistant;
  }

  const assistantId = generateUUID();
  const userSettings = await getUserSettings({ userId: user.id });

  const [insertedAssistant] = await db
    .insert(assistantTable)
    .values({
      id: assistantId,
      name: '',
      systemPrompt: '',
      userId: user.id,
      description: '',
      instructions: '',
      promptSuggestions: [],
      voice: userSettings?.defaultSpeechVoice,
      speechOnly: userSettings?.defaultIsSpeechOnly,
    })
    .returning();

  if (!insertedAssistant) {
    throw new Error('Could not create a new assistant');
  }

  return { ...insertedAssistant, ownerSchoolIds: user.schoolIds };
}

/**
 * Link a file to a custom gpt.
 * Throws if the user is not the owner of the custom gpt.
 */
export async function linkFileToAssistant({
  fileId,
  assistantId,
  user,
}: {
  fileId: string;
  assistantId: string;
  user: Pick<UserModel, 'id'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });

  if (!(await dbVerifyFileOwner({ fileId, userId: user.id }))) {
    throw new ForbiddenError('Not authorized to link this file');
  }

  const insertedFileMapping = await dbInsertAssistantFileMapping({
    assistantId,
    fileId: fileId,
  });

  if (!insertedFileMapping) {
    throw new Error('Could not link file to assistant');
  }
}

/**
 * Delete file mapping and the file entity itself from database.
 * Also deletes the actual file from S3.
 * Throws if the user is not the owner of the custom gpt.
 */
export async function deleteFileMappingAndEntity({
  assistantId,
  fileId,
  user,
}: {
  assistantId: string;
  fileId: string;
  user: Pick<UserModel, 'id'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });

  if (
    (await dbGetFileForAssistant({ assistantId, fileId })) === undefined ||
    !(await dbVerifyFileOwner({ fileId, userId: user.id }))
  ) {
    throw new ForbiddenError('Not authorized to delete this file');
  }

  // Delete the mapping and remove the file only when it has no other references.
  const fileWasDeleted = await db.transaction(async (tx) => {
    await tx
      .delete(AssistantFileMapping)
      .where(
        and(
          eq(AssistantFileMapping.assistantId, assistantId),
          eq(AssistantFileMapping.fileId, fileId),
        ),
      );
    return dbDeleteFileIfUnreferenced(tx, fileId);
  });

  if (fileWasDeleted) {
    await deleteMessageAttachments([fileId]);
  }
}

/**
 * Get file mappings for a custom gpt.
 * Throws if the user is not authorized to access the custom gpt:
 * - NotFound if the custom gpt does not exist
 * - Forbidden if the custom gpt is private and the user is not the owner
 * - Forbidden if the custom gpt is school-level and the user is not in the same school
 */
export async function getFileMappings({
  assistantId,
  user,
}: {
  assistantId: string;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}): Promise<FileModel[]> {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyReadAccess({
    item: assistant,
    user,
  });

  return await dbGetRelatedAssistantFiles(assistantId);
}

/**
 * User can share an assistant they own with the school, or unshare it (private).
 * Community sharing is handled separately via the community-template-request workflow;
 * this function is not authorized to change it.
 */
export async function updateAssistantSchoolSharing({
  isSchoolShared,
  assistantId,
  user,
}: {
  isSchoolShared: boolean;
  assistantId: string;
  user: Pick<UserModel, 'id'>;
}) {
  checkParameterUUID(assistantId);

  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });
  verifySuspensionState({ item: assistant });

  if (assistant.isSchoolShared === isSchoolShared) {
    return assistant;
  }

  if (!isSchoolShared) {
    await verifyCommunitySharingInactive({
      entityRef: { entityType: 'assistant', entityId: assistantId },
      isCommunityShared: assistant.isCommunityShared,
    });
  }

  const preservedUpdatedAt = getPreservedUpdatedAtForExemptedKeys({
    entity: assistant,
    values: { isSchoolShared },
    exemptedKeys: ['isSchoolShared'],
  });

  const [updatedAssistant] = await db
    .update(assistantTable)
    .set({ isSchoolShared, ...(preservedUpdatedAt ? { updatedAt: preservedUpdatedAt } : {}) })
    .where(and(eq(assistantTable.id, assistantId), eq(assistantTable.userId, user.id)))
    .returning();

  if (!updatedAssistant) {
    throw new Error('Could not update the school sharing state of the assistant');
  }

  return updatedAssistant;
}

const updateAssistantSchema = assistantUpdateSchema.omit({
  id: true,
  isDeleted: true,
  originalAssistantId: true,
  isSchoolShared: true,
  isCommunityShared: true,
  isGlobal: true,
  pictureId: true,
});

/**
 * Update assistant properties.
 * Throws if the user is not the owner of the assistant.
 */
export async function updateAssistant({
  assistantId,
  user,
  assistantProps,
}: {
  assistantId: string;
  user: Pick<UserModel, 'id'>;
  assistantProps: z.infer<typeof updateAssistantSchema>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });

  const parsedValues = updateAssistantSchema.parse(assistantProps);
  const changedKeys = getChangedKeys({
    entity: assistant,
    values: parsedValues,
  });

  if (changedKeys.length === 0) {
    return assistant;
  }

  if (changedKeys.includes('hasLinkAccess') && !parsedValues.hasLinkAccess) {
    await verifyCommunitySharingInactive({
      entityRef: { entityType: 'assistant', entityId: assistantId },
      isCommunityShared: assistant.isCommunityShared,
    });
  }

  const preservedUpdatedAt = getPreservedUpdatedAtForExemptedKeys({
    entity: assistant,
    values: parsedValues,
    exemptedKeys: ['hasLinkAccess'],
  });

  const [updatedAssistant] = await db
    .update(assistantTable)
    .set({ ...parsedValues, ...(preservedUpdatedAt ? { updatedAt: preservedUpdatedAt } : {}) })
    .where(and(eq(assistantTable.id, assistantId), eq(assistantTable.userId, user.id)))
    .returning();

  if (!updatedAssistant) {
    throw new Error('Could not update the assistant');
  }

  return updatedAssistant;
}

/**
 * Deletes an assistant.
 * Throws if the user is not the owner of the assistant.
 * Also deletes all related files and the avatar picture from S3.
 */
export async function deleteAssistant({
  assistantId,
  user,
}: {
  assistantId: string;
  user: Pick<UserModel, 'id' | 'schoolIds'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });

  // delete assistant from db
  const { deletedAssistant, deletedFileIds } = await dbDeleteAssistantByIdAndUser({
    gptId: assistantId,
    user,
  });

  // delete avatar picture from S3
  await deleteAvatarPicture(assistant.pictureId);

  // delete all related files from s3
  await deleteMessageAttachments(deletedFileIds);

  return deletedAssistant;
}

export async function uploadAvatarPictureForAssistant({
  assistantId,
  croppedImageBlob,
  user,
}: {
  assistantId: string;
  croppedImageBlob: Blob;
  user: Pick<UserModel, 'id'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyWriteAccess({ item: assistant, user });

  // Compute hash of the blob for cache busting
  const hash = await computeBlobHash(croppedImageBlob);
  const key = buildAssistantPictureKey(assistantId, buildAvatarFilename(hash));
  const oldKey = assistant.pictureId;
  if (oldKey === key) {
    // image didn't change, skip update
    return {
      picturePath: key,
      signedUrl: await getAvatarPictureUrl(key),
    };
  }

  // Upload new avatar
  await uploadFileToS3({
    key,
    body: croppedImageBlob,
    contentType: croppedImageBlob.type,
  });

  // Change pictureId in db
  const [updatedAssistant] = await db
    .update(assistantTable)
    .set({ pictureId: key })
    .where(and(eq(assistantTable.id, assistantId), eq(assistantTable.userId, user.id)))
    .returning();

  if (!updatedAssistant) {
    throw new Error('Could not update the assistant');
  }

  // Delete old avatar if it exists
  if (assistant.pictureId) {
    try {
      await deleteFileFromS3({ key: assistant.pictureId });
    } catch {
      // Silently ignore error, cleanup job will delete unreferenced files later
    }
  }

  return {
    picturePath: key,
    signedUrl: await getAvatarPictureUrl(key),
  };
}

/**
 * Downloads a file for an assistant.
 *
 * Authorization checks:
 * - User must have access to the assistant.
 * - The file must belong to the assistant.
 */
export async function downloadFileFromAssistant({
  assistantId,
  fileId,
  user,
}: {
  assistantId: string;
  fileId: string;
  user: Pick<UserModel, 'id' | 'schoolIds' | 'federalStateId'>;
}) {
  checkParameterUUID(assistantId);
  const assistant = await dbGetAssistantById({ assistantId });
  verifyReadAccess({
    item: assistant,
    user,
  });

  const file = await dbGetFileForAssistant({ fileId, assistantId });
  if (!file) {
    throw new NotFoundError('File not found');
  }

  return getReadOnlySignedUrl({
    key: `message_attachments/${fileId}`,
    filename: file.name,
    attachment: true,
    options: { expiresIn: ONE_HOUR },
  });
}
