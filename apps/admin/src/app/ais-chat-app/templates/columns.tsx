'use client';

import { TemplateListItemModel } from '@shared/templates/template';
import { formatDateToGermanTimestamp } from '@shared/utils/date';
import { ColumnDef } from '@tanstack/react-table';
import { DataTableFeatures } from '@ui/components/data-table';

import { sortableHeader } from '@/components/common/SortableHeader';

import { getTemplateTypeName } from './templateTypeName';

export const columns: ColumnDef<DataTableFeatures, TemplateListItemModel>[] = [
  {
    accessorKey: 'id',
    header: 'Id',
    enableSorting: false,
  },
  {
    accessorKey: 'originalId',
    header: 'Original Id',
    enableSorting: false,
    cell: ({ row }) => row.original.originalId ?? '—',
  },
  {
    accessorKey: 'type',
    header: sortableHeader('Typ'),
    cell: ({ row }) => getTemplateTypeName(row.original.type),
  },
  {
    accessorKey: 'name',
    header: sortableHeader('Name'),
  },
  {
    accessorKey: 'federalStateCount',
    header: 'Bundesländer',
    enableSorting: false,
    cell: ({ row }) => `${row.original.federalStateCount}/${row.original.federalStateTotal}`,
  },
  {
    accessorKey: 'createdAt',
    header: sortableHeader('Erstellt am'),
    cell: ({ row }) => formatDateToGermanTimestamp(row.original.createdAt),
  },
];
