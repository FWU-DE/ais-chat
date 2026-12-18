// @vitest-environment jsdom

import { zodResolver } from '@hookform/resolvers/zod';
import { imageGenerationLimitSchema } from '@shared/db/schema';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { useFormAutosave } from '@/hooks/use-form-autosave';

import {
  CustomChatImageGenerationEditView,
  CustomChatImageGenerationView,
} from './custom-chat-image-generation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
const featureToggles = vi.hoisted(() => ({ isImageGenerationEnabled: true }));
vi.mock('../providers/federal-state-provider', () => ({
  useFederalState: () => ({ featureToggles }),
}));

const schema = z.object({ name: z.string(), imageGenerationLimit: imageGenerationLimitSchema });

function Editor({
  initialLimit,
  save,
}: {
  initialLimit: number | null;
  save: (value: number | null | undefined) => void;
}) {
  const initialValues = { name: 'Original', imageGenerationLimit: initialLimit };
  const { control, getValues, setValue, reset, trigger, formState } = useForm({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
    mode: 'onBlur',
  });

  const { flushAutoSave } = useFormAutosave<typeof initialValues>({
    initialValues,
    getValues,
    reset,
    isDirty: formState.isDirty,
    validate: trigger,
    saveValues: async (_, changedValue) => {
      save(changedValue('imageGenerationLimit'));
      return true;
    },
  });

  return (
    <>
      <button
        type="button"
        name="rename"
        onClick={() => {
          setValue('name', 'Renamed');
          void flushAutoSave();
        }}
      >
        Rename
      </button>
      <CustomChatImageGenerationEditView control={control} onSave={flushAutoSave} />
    </>
  );
}

describe('custom chat image generation', () => {
  const container = document.createElement('div');
  const save = vi.fn();
  let root: ReturnType<typeof createRoot>;

  function renderEditor(initialLimit: number | null) {
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<Editor initialLimit={initialLimit} save={save} />));
  }

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    save.mockClear();
    featureToggles.isImageGenerationEnabled = true;
  });

  it('hides both editing and read-only settings when generation is unavailable', () => {
    featureToggles.isImageGenerationEnabled = false;
    renderEditor(4);
    expect(container.querySelector('[role="switch"], input[type="number"]')).toBeNull();
    act(() => root.render(<CustomChatImageGenerationView imageGenerationLimit={4} />));
    expect(container.childElementCount).toBe(0);
  });

  it('opts in with a one-image limit and persists null when switched off', async () => {
    renderEditor(null);
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(container.querySelector('input[type="number"]')).toBeNull();

    await act(async () => toggle.click());
    expect(save).toHaveBeenLastCalledWith(1);
    expect(container.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('1');

    await act(async () => toggle.click());
    expect(save).toHaveBeenLastCalledWith(null);
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });

  it('omits the last saved limit when only the name changes', async () => {
    renderEditor(null);
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    await act(async () => toggle.click());
    expect(save).toHaveBeenLastCalledWith(1);

    const rename = container.querySelector<HTMLButtonElement>('button[name="rename"]')!;
    await act(async () => rename.click());
    expect(save).toHaveBeenLastCalledWith(undefined);
  });

  it('loads the existing limit and saves only valid edits on blur', async () => {
    renderEditor(4);
    const input = container.querySelector<HTMLInputElement>('input[type="number"]')!;
    expect(input.value).toBe('4');

    async function edit(value: number) {
      await act(async () => {
        input.focus();
        input.valueAsNumber = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.blur();
      });
    }

    await edit(Number.NaN);
    expect(input.value).toBe('');
    expect(save).not.toHaveBeenCalled();

    await edit(0);
    expect(save).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('invalid-limit');

    await edit(3);
    expect(save).toHaveBeenCalledWith(3);
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });
});
