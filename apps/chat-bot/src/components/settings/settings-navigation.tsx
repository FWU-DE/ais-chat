'use client';

import { ClipboardTextIcon, GearSixIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { cn } from '@ui/lib/utils';
import { useTranslations } from 'next-intl';
import type React from 'react';

export type SettingsSection = 'general' | 'personal-context';

export function SettingsNavigation({
  activeSection,
  onSectionChange,
  activeItemRef,
}: {
  activeSection: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  /** Receives the button of the active section, e.g. to focus it when the dialog opens. */
  activeItemRef?: React.Ref<HTMLButtonElement>;
}) {
  const t = useTranslations('settings');
  const items = [
    { value: 'general', label: t('general-label'), Icon: GearSixIcon },
    { value: 'personal-context', label: t('personal-context.label'), Icon: ClipboardTextIcon },
  ] as const;

  return (
    <nav aria-label={t('navigation-label')} className="shrink-0 sm:w-56">
      <ul className="flex flex-row flex-wrap gap-2 sm:flex-col">
        {items.map(({ value, label, Icon }) => {
          const isActive = activeSection === value;
          return (
            <li key={value}>
              <Button
                ref={isActive ? activeItemRef : undefined}
                type="button"
                variant="ghost"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSectionChange(value)}
                data-testid={`settings-navigation-${value}`}
                className={cn(
                  'h-auto w-full justify-start rounded-lg px-3 py-2 text-left',
                  isActive
                    ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                    : 'hover:bg-sidebar-accent/60',
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </Button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
