'use server';
import { createTemplateFromUrl, getTemplates } from '@ais-chat/shared/templates/template-service';
import { runServerAction } from '@shared/actions/run-server-action';
import z from 'zod';

import { requireAdminOrEditorAuth } from '@/auth/requireAdminAuth';

export async function getTemplatesAction(userId?: string) {
  await requireAdminOrEditorAuth();

  return runServerAction('getTemplatesAction', (id?: string) =>
    getTemplates(id === undefined ? undefined : z.uuid().parse(id)),
  )(userId);
}

export async function createTemplateFromUrlAction(url: string) {
  await requireAdminOrEditorAuth();

  return runServerAction('createTemplateFromUrlAction', createTemplateFromUrl)(url);
}
