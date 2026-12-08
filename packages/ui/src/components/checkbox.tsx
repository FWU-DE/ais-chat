'use client';

import * as React from 'react';

import { cn } from '../lib/utils';

type CheckboxProps = Omit<React.ComponentProps<'input'>, 'type' | 'checked' | 'defaultChecked'> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

/**
 * Native checkbox (`<input type="checkbox">`) with custom styling.
 * Associate it with a visible label via `id` + `<label htmlFor>`.
 */
function Checkbox({ className, onKeyDown, onChange, onCheckedChange, ...props }: CheckboxProps) {
  const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (event) => {
    onKeyDown?.(event);

    // Keep toggling with Enter (in addition to the native Space) as before
    if (event.defaultPrevented || event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    event.currentTarget.click();
  };

  const handleChange: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    onChange?.(event);
    onCheckedChange?.(event.target.checked);
  };

  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      onKeyDown={handleKeyDown}
      onChange={handleChange}
      className={cn(
        'checkbox-checkmark appearance-none border-(--dark-gray) border dark:bg-input/30 checked:border-primary checked:bg-primary dark:checked:border-primary dark:checked:bg-primary aria-invalid:checked:border-primary aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 m-0 size-4 rounded-[2px] transition-colors group-has-disabled/field:opacity-50 focus-visible:ring-3 aria-invalid:ring-3 peer relative shrink-0 cursor-pointer outline-none after:absolute after:-inset-x-3 after:-inset-y-2 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Checkbox };
