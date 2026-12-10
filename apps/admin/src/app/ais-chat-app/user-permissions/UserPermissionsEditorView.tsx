'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  NOTE_MAX_LENGTH,
  USER_PERMISSION_KEYS,
  USER_PERMISSIONS,
  type UserLookupResult,
  userPermissionsSchema,
  type UserPermissionsWithUserInfoModel,
} from '@shared/user-permissions/user-permission';
import { ConfirmAlertDialog, useConfirmAlertDialog } from '@ui/components/alert-dialog';
import { Button } from '@ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/components/card';
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from '@ui/components/field';
import { FormField } from '@ui/components/form/form-field';
import { FormFieldCheckbox } from '@ui/components/form/form-field-checkbox';
import { Input } from '@ui/components/input';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import z from 'zod';

import { ROUTES } from '@/consts/routes';

import {
  createUserPermissionEntryAction,
  deleteUserPermissionEntryAction,
  lookupUserForPermissionsAction,
  updateUserPermissionEntryAction,
} from './actions';

const LOOKUP_DEBOUNCE_MS = 400;

const editFormSchema = z.object({
  // One checkbox per permission, so every key is required in the form.
  permissions: userPermissionsSchema.required(),
  note: z.string().max(NOTE_MAX_LENGTH, `Maximal ${NOTE_MAX_LENGTH} Zeichen erlaubt.`),
});
type EditForm = z.infer<typeof editFormSchema>;

function buildFormValues(entry?: UserPermissionsWithUserInfoModel): EditForm {
  return {
    permissions: Object.fromEntries(
      USER_PERMISSION_KEYS.map((key) => [key, entry?.permissions[key] === true]),
    ) as EditForm['permissions'],
    note: entry?.note ?? '',
  };
}

function FederalStateInfo({ lookup }: { lookup: UserLookupResult | null }) {
  if (!lookup) {
    return <p className="text-sm text-muted-foreground">–</p>;
  }
  if (!lookup.isKnownUser) {
    return <p className="text-sm text-muted-foreground">Nutzer unbekannt</p>;
  }
  return <p className="text-sm">{lookup.federalStateId ?? '–'}</p>;
}

export type UserPermissionsEditorViewProps = {
  entry?: UserPermissionsWithUserInfoModel;
};

export default function UserPermissionsEditorView({ entry }: UserPermissionsEditorViewProps) {
  const router = useRouter();
  const isEdit = entry !== undefined;
  const [userIdInput, setUserIdInput] = useState('');
  const [newUserLookup, setNewUserLookup] = useState<{
    userId: string;
    result: UserLookupResult;
  } | null>(null);
  const { dialogProps, confirm } = useConfirmAlertDialog();
  const { dialogProps: revokeDialogProps, confirm: confirmRevoke } = useConfirmAlertDialog();

  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
    reset,
  } = useForm<EditForm>({
    resolver: zodResolver(editFormSchema),
    defaultValues: buildFormValues(entry),
  });

  const trimmedUserId = userIdInput.trim();
  const isValidUserId = z.uuid().safeParse(trimmedUserId).success;

  useEffect(() => {
    if (isEdit || !isValidUserId) {
      return;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      const result = await lookupUserForPermissionsAction(trimmedUserId);
      if (cancelled) {
        return;
      }
      if (result.success) {
        setNewUserLookup({ userId: trimmedUserId, result: result.value });
      } else {
        toast.error(`Fehler beim Abrufen des Nutzers: ${result.error.message}`);
      }
    }, LOOKUP_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [isEdit, isValidUserId, trimmedUserId]);

  const lookup: UserLookupResult | null = entry
    ? {
        isKnownUser: entry.isKnownUser,
        federalStateId: entry.federalStateId,
        hasPermissionsEntry: true,
      }
    : newUserLookup?.userId === trimmedUserId
      ? newUserLookup.result
      : null;
  const hasExistingEntry = !isEdit && lookup?.hasPermissionsEntry === true;
  const canSubmit = isEdit ? isDirty : isValidUserId && lookup !== null && !hasExistingEntry;

  async function onSubmit(data: EditForm) {
    if (isEdit) {
      const result = await updateUserPermissionEntryAction(entry.userId, data);
      if (!result.success) {
        toast.error(`Fehler beim Speichern: ${result.error.message}`);
        return;
      }
      toast.success('Berechtigungen erfolgreich gespeichert.');
      reset(data);
      router.refresh();
      return;
    }

    const result = await createUserPermissionEntryAction(trimmedUserId, data);
    if (!result.success) {
      toast.error(`Fehler beim Speichern: ${result.error.message}`);
      return;
    }
    toast.success('Berechtigungen erfolgreich angelegt.');
    router.push(ROUTES.app.userPermissions);
  }

  function handleDelete() {
    if (!entry) {
      return;
    }
    confirm(async () => {
      const result = await deleteUserPermissionEntryAction(entry.userId);
      if (!result.success) {
        toast.error(`Fehler beim Löschen: ${result.error.message}`);
        throw new Error(result.error.message);
      }
      toast.success('Eintrag erfolgreich gelöscht.');
      router.push(ROUTES.app.userPermissions);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isEdit ? 'Berechtigungen bearbeiten' : 'Neue Berechtigungen'}</CardTitle>
        <CardDescription>
          Zusätzliche Berechtigungen und Notizen für einen Nutzer der ais-chat-app.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-8"
          onSubmit={handleSubmit(onSubmit)}
          inert={isSubmitting}
        >
          <Field data-invalid={!isEdit && trimmedUserId !== '' && !isValidUserId}>
            <FieldLabel htmlFor="userId">Nutzer-ID</FieldLabel>
            {isEdit ? (
              <Input id="userId" value={entry.userId} readOnly className="font-mono" />
            ) : (
              <>
                <FieldDescription>Die UUID des Nutzers aus der ais-chat-app.</FieldDescription>
                <Input
                  id="userId"
                  value={userIdInput}
                  onChange={(event) => setUserIdInput(event.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="font-mono"
                  aria-invalid={trimmedUserId !== '' && !isValidUserId}
                />
                {trimmedUserId !== '' && !isValidUserId && (
                  <p className="text-sm text-destructive">Bitte eine gültige UUID eingeben.</p>
                )}
                {hasExistingEntry && (
                  <p className="text-sm">
                    Für diesen Nutzer existiert bereits ein Eintrag.{' '}
                    <Link
                      className="underline"
                      href={ROUTES.app.userPermissionsDetails(trimmedUserId)}
                    >
                      Zum Eintrag
                    </Link>
                  </p>
                )}
              </>
            )}
          </Field>

          <Field>
            <FieldLabel>Bundesland</FieldLabel>
            <FederalStateInfo lookup={lookup} />
          </Field>

          <FormField
            name="note"
            label="Notiz"
            description="Optional: Interne Notiz zu diesem Nutzer."
            control={control}
            type="textArea"
            maxLength={NOTE_MAX_LENGTH}
          />

          {isEdit && entry.permissions.createOfficialTemplates && (
            <Field>
              <FieldLabel>Offizielle Vorlagen</FieldLabel>
              <Link className="text-sm underline" href={ROUTES.app.templatesOfUser(entry.userId)}>
                Vorlagen anzeigen
              </Link>
            </Field>
          )}

          <FieldSet>
            <FieldLegend variant="label">Berechtigungen</FieldLegend>
            {USER_PERMISSION_KEYS.map((key) => (
              <FormFieldCheckbox
                key={key}
                control={control}
                name={`permissions.${key}`}
                label={USER_PERMISSIONS[key]}
                variant="compact"
                onCheckedChange={
                  key === 'createOfficialTemplates'
                    ? (checked, applyChange) => {
                        if (checked) {
                          applyChange(true);
                        } else {
                          confirmRevoke(() => applyChange(false));
                        }
                      }
                    : undefined
                }
              />
            ))}
          </FieldSet>

          <CardAction className="flex w-full flex-col gap-3 sm:flex-row sm:justify-between">
            <div>
              {isEdit && (
                <Button type="button" variant="destructive" onClick={handleDelete}>
                  Löschen
                </Button>
              )}
            </div>
            <Button type="submit" disabled={!canSubmit}>
              Speichern
            </Button>
          </CardAction>
        </form>
      </CardContent>
      <ConfirmAlertDialog
        {...revokeDialogProps}
        title="Berechtigung entfernen?"
        description="Alle bestehenden offiziellen Vorlagen dieses Nutzers sind danach für keinen Nutzer mehr sichtbar."
        confirmLabel="OK"
        cancelLabel="Abbrechen"
        confirmVariant="default"
      />
      <ConfirmAlertDialog
        {...dialogProps}
        title="Eintrag löschen?"
        description="Alle Berechtigungen und die Notiz dieses Nutzers werden entfernt."
        confirmLabel="Löschen"
        cancelLabel="Abbrechen"
      />
    </Card>
  );
}
