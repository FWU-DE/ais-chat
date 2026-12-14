'use client';

import { TemplateListItemModel } from '@shared/templates/template';
import { type ColumnFiltersState } from '@tanstack/react-table';
import { Button } from '@ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/components/card';
import { Checkbox } from '@ui/components/checkbox';
import { DataTable } from '@ui/components/data-table';
import { FieldLabel } from '@ui/components/field';
import { Input } from '@ui/components/input';
import { Skeleton } from '@ui/components/skeleton';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { ROUTES } from '@/consts/routes';

import { getTemplatesAction } from './actions';
import { columns } from './columns';
import { CreateTemplateModal } from './CreateTemplateModal';

export default function TemplateListView({ userId }: { userId?: string }) {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateListItemModel[]>();
  const [isPending, startTransition] = useTransition();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [showDeletedTemplates, setShowDeletedTemplates] = useState(false);

  const isLoading = isPending || templates === undefined;
  const visibleTemplates = showDeletedTemplates
    ? (templates ?? [])
    : (templates ?? []).filter((template) => !template.isDeleted);

  const loadTemplates = async () => {
    startTransition(async () => {
      const result = await getTemplatesAction(userId);
      if (result.success) {
        setTemplates(result.value);
      } else {
        toast.error(result.error.message);
        setTemplates([]);
      }
    });
  };

  useEffect(() => {
    void loadTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const handleModalSuccess = () => {
    void loadTemplates();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Offizielle Vorlagen</CardTitle>
          <CardDescription>
            Liste aller offiziellen Vorlagen, Dialogpartner, Assistenten und Lernszenarien.
          </CardDescription>
          <CardAction>
            <Button onClick={() => setIsModalOpen(true)}>Neue Vorlage</Button>
            <Button disabled={isPending} onClick={loadTemplates} className="ml-2">
              {isPending ? 'Lädt...' : 'Aktualisieren'}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {userId && (
            <div className="mb-4 flex items-center gap-4">
              <p className="text-sm">
                Offizielle Vorlagen von <span className="font-mono">{userId}</span>
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link href={ROUTES.app.templates}>Filter entfernen</Link>
              </Button>
            </div>
          )}
          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-full rounded" />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-row gap-8 items-center">
                <Input
                  placeholder="Nach Name filtern"
                  value={(columnFilters.find((f) => f.id === 'name')?.value as string) ?? ''}
                  onChange={(e) => setColumnFilters([{ id: 'name', value: e.target.value }])}
                  className="max-w-sm"
                />
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="show-deleted-templates"
                    checked={showDeletedTemplates}
                    onCheckedChange={(checked) => setShowDeletedTemplates(checked === true)}
                  />
                  <FieldLabel htmlFor="show-deleted-templates">
                    gelöschte Vorlagen anzeigen
                  </FieldLabel>
                </div>
              </div>
              <DataTable
                columns={columns}
                data={visibleTemplates}
                rowClickHandler={(template) =>
                  router.push(ROUTES.app.template(template.type, template.id))
                }
                columnFilters={columnFilters}
                onColumnFiltersChange={setColumnFilters}
                testId="template-list-table"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <CreateTemplateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
      />
    </>
  );
}
