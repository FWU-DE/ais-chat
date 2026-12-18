'use client';

import { CheckIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '../lib/utils';

type CheckboxProps = Omit<
  React.ComponentProps<'input'>,
  'type' | 'checked' | 'defaultChecked' | 'onChange'
> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
};

/**
 * Native checkbox (`<input type="checkbox">`), so that it is correctly associated with its
 * `<label>` and announced by assistive technologies. `className` is applied to the wrapper.
 */
function Checkbox({
  className,
  checked,
  defaultChecked,
  onChange,
  onCheckedChange,
  onKeyDown,
  ...props
}: CheckboxProps) {
  const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (event) => {
    onKeyDown?.(event);

    if (event.defaultPrevented || event.key !== 'Enter') {
      return;
    }

    // Toggle on Enter as well instead of submitting the surrounding form
    event.preventDefault();
    event.currentTarget.click();
  };

  return (
    <span data-slot="checkbox-wrapper" className={cn('relative inline-flex shrink-0', className)}>
      <input
        type="checkbox"
        data-slot="checkbox"
        // Controlled unless a default value is given, also when `checked` is still undefined
        checked={defaultChecked === undefined ? checked === true : undefined}
        defaultChecked={defaultChecked}
        onChange={(event) => {
          onChange?.(event);
          onCheckedChange?.(event.target.checked);
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          'peer size-4 shrink-0 appearance-none rounded-[2px] border border-(--dark-gray) outline-none transition-colors dark:bg-input/30',
          'checked:border-primary checked:bg-primary dark:checked:border-primary dark:checked:bg-primary',
          'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:checked:border-primary dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
          'group-has-disabled/field:opacity-50 disabled:cursor-not-allowed disabled:opacity-50',
        )}
        {...props}
      />
      <CheckIcon
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-white peer-checked:block"
      />
    </span>
  );
}

export { Checkbox };
