'use client';

import {
  USER_PERMISSION_KEYS,
  USER_PERMISSIONS,
  type UserPermissionKey,
  type UserPermissionsWithUserInfoModel,
} from '@shared/user-permissions/user-permission';
import { Button } from '@ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/components/card';
import { Chip } from '@ui/components/chip';
import { Input } from '@ui/components/input';
import { MultipleSelectDropdown } from '@ui/components/multiple-select-dropdown';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ui/components/table';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { ClickableTableRow } from '@/components/common/ClickableTableRow';
import { ROUTES } from '@/consts/routes';

const NOTE_PREVIEW_LENGTH = 60;

const PERMISSION_OPTION_GROUPS = [
  { options: USER_PERMISSION_KEYS.map((key) => ({ value: key, label: USER_PERMISSIONS[key] })) },
];

function getActivePermissions(entry: UserPermissionsWithUserInfoModel): UserPermissionKey[] {
  return USER_PERMISSION_KEYS.filter((key) => entry.permissions[key] === true);
}

function truncateNote(note: string | null) {
  if (!note) {
    return '';
  }
  if (note.length <= NOTE_PREVIEW_LENGTH) {
    return note;
  }
  return `${note.slice(0, NOTE_PREVIEW_LENGTH - 3)}...`;
}

export default function UserPermissionsListView({
  entries,
}: {
  entries: UserPermissionsWithUserInfoModel[];
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<UserPermissionKey[]>([]);

  const filteredEntries = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchesText =
        search === '' ||
        (entry.note ?? '').toLowerCase().includes(search) ||
        entry.updatedByName.toLowerCase().includes(search);
      const matchesPermissions = selectedPermissions.every((key) => entry.permissions[key]);
      return matchesText && matchesPermissions;
    });
  }, [entries, searchText, selectedPermissions]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Berechtigungen</CardTitle>
        <CardDescription>Zusätzliche Berechtigungen für Nutzer der ais-chat-app.</CardDescription>
        <CardAction>
          <Button asChild>
            <Link href={ROUTES.app.userPermissionsNew}>Neu</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Input
            aria-label="Nach Notiz oder Bearbeiter filtern"
            placeholder="Nach Notiz oder Bearbeiter filtern"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="sm:max-w-sm"
          />
          <div className="sm:w-72">
            <MultipleSelectDropdown
              label="Berechtigungen"
              value={selectedPermissions}
              onValueChange={setSelectedPermissions}
              optionGroups={PERMISSION_OPTION_GROUPS}
              placeholder="Alle"
              testId="user-permissions-filter"
              selectedCountLabel={(count) => `${count} ausgewählt`}
              showSelectAll={false}
            />
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nutzer-ID</TableHead>
              <TableHead>Bundesland</TableHead>
              <TableHead>Berechtigungen</TableHead>
              <TableHead>Notiz</TableHead>
              <TableHead>Geändert am</TableHead>
              <TableHead>Geändert von</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEntries.map((entry) => (
              <ClickableTableRow
                key={entry.userId}
                href={ROUTES.app.userPermissionsDetails(entry.userId)}
              >
                <TableCell className="font-mono text-xs">{entry.userId}</TableCell>
                <TableCell>{entry.federalStateId ?? '–'}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {getActivePermissions(entry).map((key) => (
                      <Chip key={key} size="sm" label={USER_PERMISSIONS[key]} />
                    ))}
                  </div>
                </TableCell>
                <TableCell>{truncateNote(entry.note)}</TableCell>
                <TableCell>{entry.updatedAt.toLocaleString()}</TableCell>
                <TableCell>{entry.updatedByName}</TableCell>
              </ClickableTableRow>
            ))}
            {filteredEntries.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  Keine Einträge gefunden.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
