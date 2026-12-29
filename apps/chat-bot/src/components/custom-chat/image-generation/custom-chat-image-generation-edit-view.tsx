'use client';

import { Card, CardContent } from '@ui/components/card';
import { useTranslations } from 'next-intl';
import { FieldValues } from 'react-hook-form';

import { CustomChatHeading2 } from '../custom-chat-heading2';
import {
  ImageGenerationEditView,
  ImageGenerationEditViewProps,
} from './image-generation-edit-view';

export function CustomChatImageGenerationEditView<TFieldValues extends FieldValues = FieldValues>(
  props: ImageGenerationEditViewProps<TFieldValues>,
) {
  const t = useTranslations('custom-chat.image-generation');

  return (
    <div className="flex flex-col gap-3 mt-10">
      <CustomChatHeading2 text={t('heading')} tooltip={t('heading-tooltip')} />
      <Card>
        <CardContent>
          <ImageGenerationEditView {...props} />
        </CardContent>
      </Card>
    </div>
  );
}
