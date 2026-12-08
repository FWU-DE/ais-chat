'use server';
import { createTemplateFromUrl, getTemplates } from '@ais-chat/shared/templates/template-service';
import z from 'zod';

import { requireAdminOrEditorAuth } from '@/auth/requireAdminAuth';

export async function getTemplatesAction(userId?: string) {
  await requireAdminOrEditorAuth();

  return getTemplates(userId === undefined ? undefined : z.uuid().parse(userId));
}

export async function createTemplateFromUrlAction(url: string) {
  await requireAdminOrEditorAuth();

  return createTemplateFromUrl(url);
}
