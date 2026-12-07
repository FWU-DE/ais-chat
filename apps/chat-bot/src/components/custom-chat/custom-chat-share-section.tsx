'use client';

import { LinkIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { Card, CardContent, CardRow } from '@ui/components/card';
import { Checkbox } from '@ui/components/checkbox';
import CheckboxWithInfo from '@ui/components/common/checkbox-with-info';
import { FieldGroup, FieldLabel } from '@ui/components/field';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { Control, FieldValues, Path, useController, useWatch } from 'react-hook-form';

import { useToast } from '@/components/common/toast';

import { useFederalState } from '../providers/federal-state-provider';
import { CustomChatHeading2 } from './custom-chat-heading2';
import { CustomShareConfirmationDialog } from './custom-share-confirmation-dialog';
import { CustomShareRemovalConfirmationDialog } from './custom-share-removal-confirmation-dialog';

type CustomShareSectionProps<T extends FieldValues> = {
  control: Control<T>;
  schoolSharingName: Path<T>;
  communitySharingName: Path<T>;
  linkSharingName: Path<T>;
  linkToShare: string;
  onShareChange?: (change: { name: Path<T>; checked: boolean }) => void;
  suspended?: boolean;
  sharingPending?: boolean;
  officialSharing?: ReactNode;
  children?: ReactNode;
};

export default function CustomShareSection<T extends FieldValues>({
  control,
  schoolSharingName,
  communitySharingName,
  linkSharingName,
  linkToShare,
  onShareChange,
  suspended,
  sharingPending,
  officialSharing,
  children,
}: CustomShareSectionProps<T>) {
  const t = useTranslations('sharing');
  const toast = useToast();
  const [isClientMounted, setIsClientMounted] = useState(false);
  const [isCommunityConfirmOpen, setIsCommunityConfirmOpen] = useState(false);
  const [isCommunityRemovalConfirmOpen, setIsCommunityRemovalConfirmOpen] = useState(false);
  const { field: communityField } = useController({
    name: communitySharingName,
    control,
  });
  const isLinkSharingEnabled = Boolean(
    useWatch({
      control,
      name: linkSharingName,
    }),
  );
  const isCommunityShared = Boolean(
    useWatch({
      control,
      name: communitySharingName as Path<T>,
    }),
  );

  const federalState = useFederalState();
  const isBusy = !isClientMounted || Boolean(sharingPending);

  useEffect(() => {
    queueMicrotask(() => {
      setIsClientMounted(true);
    });
  }, []);

  async function handleCopyLink() {
    const url = new URL(linkToShare, window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      toast.success(t('link-copied'));
    } catch {
      toast.error(t('link-copied-error'));
    }
  }

  return (
    <div className="flex flex-col gap-3 mt-10" id="share-settings" aria-busy={isBusy}>
      <CustomChatHeading2 text={t('label')} />
      <Card>
        <CardRow className="justify-center sm:justify-start">
          {federalState?.featureToggles?.isShareTemplateWithSchoolEnabled && schoolSharingName && (
            <CheckboxWithInfo
              name={schoolSharingName}
              control={control}
              label={t('school')}
              tooltip={t('school-tooltip')}
              testId="school-sharing-checkbox"
              disabled={suspended || isBusy || isCommunityShared}
              onCheckedChange={(checked) => {
                onShareChange?.({ name: schoolSharingName, checked });
              }}
            />
          )}
          {communitySharingName && (
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  id={communityField.name + '-checkbox'}
                  aria-label={t('community')}
                  data-testid="community-sharing-checkbox"
                  checked={communityField.value}
                  disabled={suspended || isBusy}
                  onCheckedChange={(checked) => {
                    const nextChecked = checked === true;
                    if (!nextChecked) {
                      setIsCommunityRemovalConfirmOpen(true);
                      return;
                    }

                    if (Boolean(communityField.value)) {
                      return;
                    }
                    setIsCommunityConfirmOpen(true);
                  }}
                />
                <FieldLabel
                  htmlFor={communityField.name + '-checkbox'}
                  size="normal"
                  tooltip={t('community-tooltip')}
                >
                  {t('community')}
                </FieldLabel>
              </div>
            </div>
          )}
          {officialSharing}
          <CheckboxWithInfo
            name={linkSharingName}
            control={control}
            label={t('link')}
            tooltip={t('link-tooltip')}
            disabled={suspended || isBusy || isCommunityShared}
            onCheckedChange={(checked) => {
              onShareChange?.({ name: linkSharingName, checked });
            }}
          />

          <Button
            className="shrink-0"
            disabled={(!isLinkSharingEnabled && !isCommunityShared) || suspended || isBusy}
            onClick={handleCopyLink}
            aria-label={t('copy-link')}
            type="button"
          >
            <LinkIcon className="size-4" />
            {t('copy-link')}
          </Button>
        </CardRow>
        {children && (
          <CardContent>
            <FieldGroup>{children}</FieldGroup>
          </CardContent>
        )}
      </Card>

      {communitySharingName && (
        <CustomShareConfirmationDialog
          open={isCommunityConfirmOpen}
          onOpenChange={setIsCommunityConfirmOpen}
          onAccept={() => {
            communityField.onChange(true);
            onShareChange?.({ name: communitySharingName, checked: true });
          }}
        />
      )}

      {communitySharingName && (
        <CustomShareRemovalConfirmationDialog
          open={isCommunityRemovalConfirmOpen}
          onOpenChange={setIsCommunityRemovalConfirmOpen}
          onConfirm={() => {
            communityField.onChange(false);
            onShareChange?.({ name: communitySharingName, checked: false });
          }}
        />
      )}
    </div>
  );
}
