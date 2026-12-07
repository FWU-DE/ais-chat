import { userPermissionsTable } from '@shared/db/schema';
import { createInsertSchema, createSelectSchema, createUpdateSchema } from 'drizzle-zod';
import z from 'zod';

// Single source of permissions; adding one here needs no db migration (stored as jsonb).
export const USER_PERMISSIONS = {
  createOfficialTemplates: 'Offizielle Vorlagen erstellen',
} as const;

export type UserPermissionKey = keyof typeof USER_PERMISSIONS;

export const USER_PERMISSION_KEYS = Object.keys(USER_PERMISSIONS) as UserPermissionKey[];

export const userPermissionsSchema = z.object(
  Object.fromEntries(USER_PERMISSION_KEYS.map((key) => [key, z.boolean().optional()])) as Record<
    UserPermissionKey,
    z.ZodOptional<z.ZodBoolean>
  >,
);
export type UserPermissions = z.infer<typeof userPermissionsSchema>;

export const NOTE_MAX_LENGTH = 2000;

const noteSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().max(NOTE_MAX_LENGTH).nullable(),
);

export const userPermissionsSelectSchema = createSelectSchema(userPermissionsTable).extend({
  permissions: userPermissionsSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export const userPermissionsInsertSchema = createInsertSchema(userPermissionsTable)
  .omit({ createdAt: true, updatedAt: true })
  .extend({
    userId: z.uuid(),
    permissions: userPermissionsSchema,
    note: noteSchema,
  });
export const userPermissionsUpdateSchema = createUpdateSchema(userPermissionsTable)
  .omit({ createdAt: true, createdBy: true, createdByName: true, updatedAt: true })
  .extend({
    userId: z.uuid(),
    permissions: userPermissionsSchema,
    note: noteSchema,
  });

export type UserPermissionsSelectModel = z.infer<typeof userPermissionsSelectSchema>;
export type UserPermissionsInsertModel = z.infer<typeof userPermissionsInsertSchema>;
export type UserPermissionsUpdateModel = z.infer<typeof userPermissionsUpdateSchema>;

// Joined with user_entity; the user may not exist yet.
export const userPermissionsWithUserInfoModel = userPermissionsSelectSchema.extend({
  isKnownUser: z.boolean(),
  federalStateId: z.string().nullable(),
});
export type UserPermissionsWithUserInfoModel = z.infer<typeof userPermissionsWithUserInfoModel>;

// Fields an admin can edit; the service adds userId and audit columns.
export type UserPermissionsEditableFields = Pick<
  UserPermissionsInsertModel,
  'permissions' | 'note'
>;

export type UserPermissionsEditor = {
  id: string;
  name: string;
};

export type UserLookupResult = {
  isKnownUser: boolean;
  federalStateId: string | null;
  hasPermissionsEntry: boolean;
};
