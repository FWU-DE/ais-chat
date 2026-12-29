// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

import type { ImageGenerationFields, ImageGenerationLimitFields } from './image-generation.types';
import { ImageGenerationEditView } from './image-generation-edit-view';

const onCheckedChange = vi.fn();
const onLimitBlur = vi.fn();

type FormValues = ImageGenerationFields & Partial<ImageGenerationLimitFields>;

function Harness({ initial, withLimit }: { initial: FormValues; withLimit: boolean }) {
  const { control, getValues, setValue } = useForm<
    ImageGenerationFields & ImageGenerationLimitFields
  >({
    defaultValues: { imageGenerationLimit: 5, ...initial },
  });
  return (
    <ImageGenerationEditView<ImageGenerationFields & ImageGenerationLimitFields>
      control={control}
      onCheckedChange={onCheckedChange}
      limit={
        withLimit
          ? {
              control,
              onBlur: onLimitBlur,
              getLimit: () => getValues('imageGenerationLimit'),
              setLimit: (limit) => setValue('imageGenerationLimit', limit),
            }
          : undefined
      }
    />
  );
}

function mount(initial: FormValues, withLimit: boolean) {
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root;
  act(() => {
    root = createRoot(container);
    root.render(<Harness initial={initial} withLimit={withLimit} />);
  });
  return {
    container,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function limitInput(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>(
    '[data-testid="image-generation-limit-input"]',
  );
  if (input === null) throw new Error('The limit input is not rendered');
  return input;
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('ImageGenerationEditView', () => {
  const mounted: Array<() => void> = [];

  afterEach(() => {
    mounted.splice(0).forEach((unmount) => unmount());
    vi.clearAllMocks();
  });

  function setup(initial: FormValues, withLimit = true) {
    const result = mount(initial, withLimit);
    mounted.push(result.unmount);
    return result.container;
  }

  it('hides the limit field while the option is switched off', () => {
    const container = setup({ isImageGenerationEnabled: false, imageGenerationLimit: 5 });

    expect(container.querySelector('[data-testid="image-generation-switch"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="image-generation-limit-input"]')).toBeNull();
  });

  it('shows a stored limit', () => {
    const container = setup({ isImageGenerationEnabled: true, imageGenerationLimit: 5 });

    expect(limitInput(container).value).toBe('5');
  });

  it('never shows the limit field without the limit prop, as in the assistant editor', () => {
    const container = setup({ isImageGenerationEnabled: true }, false);

    expect(container.querySelector('[data-testid="image-generation-switch"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="image-generation-limit-input"]')).toBeNull();
  });

  it('saves when the option is switched', () => {
    const container = setup({ isImageGenerationEnabled: false, imageGenerationLimit: 5 });

    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="image-generation-switch"]',
    );
    act(() => toggle?.click());

    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="image-generation-limit-input"]')).not.toBeNull();
  });

  it('keeps a limit the teacher set before when the option is switched on again', () => {
    const container = setup({ isImageGenerationEnabled: false, imageGenerationLimit: 9 });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-testid="image-generation-switch"]')
        ?.click(),
    );

    expect(limitInput(container).value).toBe('9');
  });

  it('marks the limit field as required', () => {
    const container = setup({ isImageGenerationEnabled: true, imageGenerationLimit: 4 });

    expect(limitInput(container).required).toBe(true);
  });

  it('lets the teacher empty the field while typing', () => {
    const container = setup({ isImageGenerationEnabled: true, imageGenerationLimit: 4 });

    typeInto(limitInput(container), '');

    expect(limitInput(container).value).toBe('');
  });

  it('saves when the limit field loses focus', () => {
    const container = setup({ isImageGenerationEnabled: true, imageGenerationLimit: 4 });
    const input = limitInput(container);

    act(() => {
      input.focus();
      input.blur();
    });

    expect(onLimitBlur).toHaveBeenCalledTimes(1);
  });
});
