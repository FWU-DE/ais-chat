// @vitest-environment jsdom

import type { SpeechVoice, UserSettings } from '@shared/db/schema';
import { TooltipProvider } from '@ui/components/tooltip';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Radix Select and Switch measure their size; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const mocks = vi.hoisted(() => ({
  updateUserSettingsAction: vi.fn(),
  generatePersonalContextAction: vi.fn(),
  setSettings: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  featureToggles: { isPersonalContextEnabled: true } as Record<string, boolean>,
  settings: {} as UserSettings,
  speechVoices: [] as SpeechVoice[],
}));

vi.mock('next-intl', () => {
  const t = Object.assign((key: string) => key, { rich: (key: string) => key });
  return { useTranslations: () => t };
});

vi.mock('@/app/(authed)/(chat-bot)/actions', () => ({
  updateUserSettingsAction: mocks.updateUserSettingsAction,
  generatePersonalContextAction: mocks.generatePersonalContextAction,
}));

vi.mock('@/components/custom-chat/speech/speech-voice-preview-button', () => ({
  SpeechVoicePreviewButton: () => null,
}));

vi.mock('@/components/common/toast', () => ({
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
}));

// The database toggle must not decide the dialog; only the session value from the provider does.
vi.mock('@/components/providers/federal-state-provider', () => ({
  useFederalState: () => ({ featureToggles: { isPersonalContextEnabled: true } }),
}));

vi.mock('@/components/providers/user-settings-provider', () => ({
  useUserSettings: () => ({
    settings: mocks.settings,
    setSettings: mocks.setSettings,
    speechVoices: mocks.speechVoices,
    isPersonalContextEnabled: mocks.featureToggles.isPersonalContextEnabled === true,
  }),
}));

import { SettingsDialog } from './settings-dialog';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
}

function clickGenerate() {
  act(() => getByTestId('settings-personal-context-generate').click());
}

function renderDialog() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root!: Root;
  const onOpenChange = vi.fn();

  const render = (open: boolean) =>
    act(() => {
      root.render(
        <TooltipProvider>
          <SettingsDialog userId="user-1" open={open} onOpenChange={onOpenChange} />
        </TooltipProvider>,
      );
    });

  act(() => {
    root = createRoot(container);
  });
  render(true);

  return {
    onOpenChange,
    rerender: render,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function getByTestId(testId: string) {
  const element = document.querySelector(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`Element ${testId} not found`);
  return element as HTMLElement;
}

function openPersonalContextSection() {
  act(() => getByTestId('settings-navigation-personal-context').click());
}

function typeContent(value: string) {
  const textarea = getByTestId('settings-personal-context-input') as HTMLTextAreaElement;
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function blurContent() {
  act(() => {
    getByTestId('settings-personal-context-input').dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
  });
}

async function closeDialog() {
  const closeButton = Array.from(document.querySelectorAll('button')).find(
    (button) => button.textContent === 'close',
  );
  await act(async () => {
    closeButton!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function flushPromises() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function mockSaveSucceeds() {
  mocks.updateUserSettingsAction.mockImplementation(async ({ settings }) => ({
    success: true,
    value: settings,
  }));
}

function mockSaveFails() {
  mocks.updateUserSettingsAction.mockResolvedValue({
    success: false,
    error: { message: 'failed', name: 'Error', statusCode: 500 },
  });
}

describe('SettingsDialog general settings', () => {
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.settings = { personalContext: { isEnabled: true, content: 'Mathe' } };
    mocks.speechVoices = [{ name: 'voice-1', displayName: 'Stimme 1' } as SpeechVoice];
    mockSaveSucceeds();
  });

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = '';
  });

  it('saves a changed setting without closing the dialog, together with the personal context', async () => {
    mocks.featureToggles = { isPersonalContextEnabled: true };
    const dialog = renderDialog();
    unmount = dialog.unmount;

    act(() => getByTestId('settings-speech-only-switch').click());
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: {
        defaultIsSpeechOnly: true,
        personalContext: { isEnabled: true, content: 'Mathe' },
      },
    });
    expect(mocks.setSettings).toHaveBeenCalled();
    expect(dialog.onOpenChange).not.toHaveBeenCalled();
  });

  it('does not send the personal context when the feature toggle is off', async () => {
    mocks.featureToggles = {};
    ({ unmount } = renderDialog());

    act(() => getByTestId('settings-speech-only-switch').click());
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { defaultIsSpeechOnly: true },
    });
  });

  it.each([true, false])('shows one save status when the feature toggle is %s', (isEnabled) => {
    mocks.featureToggles = { isPersonalContextEnabled: isEnabled };
    ({ unmount } = renderDialog());

    expect(document.querySelectorAll('[data-testid="autosave-saved"]')).toHaveLength(1);
    if (isEnabled) {
      openPersonalContextSection();
      expect(document.querySelectorAll('[data-testid="autosave-saved"]')).toHaveLength(1);
    }
  });

  it('does not send the empty default personal context when none was loaded', async () => {
    mocks.featureToggles = { isPersonalContextEnabled: true };
    mocks.settings = {};
    ({ unmount } = renderDialog());

    act(() => getByTestId('settings-speech-only-switch').click());
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { defaultIsSpeechOnly: true },
    });
  });

  it('sends the personal context once it was changed, also when none was loaded', async () => {
    mocks.featureToggles = { isPersonalContextEnabled: true };
    mocks.settings = {};
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    act(() => getByTestId('settings-personal-context-switch').click());
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { personalContext: { isEnabled: true, content: '' } },
    });
  });

  it('shows no toast when the dialog closes after everything was saved', async () => {
    mocks.featureToggles = { isPersonalContextEnabled: true };
    ({ unmount } = renderDialog());

    act(() => getByTestId('settings-speech-only-switch').click());
    await flushPromises();
    await closeDialog();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});

describe('SettingsDialog personal context', () => {
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.featureToggles = { isPersonalContextEnabled: true };
    mocks.settings = {};
    mocks.speechVoices = [];
    mockSaveSucceeds();
  });

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = '';
  });

  it('focuses the active navigation entry "Allgemein" when the dialog opens', async () => {
    ({ unmount } = renderDialog());
    await flushPromises();

    expect(document.activeElement).toBe(getByTestId('settings-navigation-general'));
  });

  it('keeps the dialog height when switching sections', () => {
    ({ unmount } = renderDialog());
    const dialog = document.querySelector('[role="dialog"]')!;
    const heightClass = [...dialog.classList].find((name) => name.startsWith('h-['));

    openPersonalContextSection();

    expect(heightClass).toBe('h-[min(48rem,85vh)]');
    expect(document.querySelector('[role="dialog"]')!.classList).toContain(heightClass);
  });

  it('hides the navigation and the section when the feature toggle is off', () => {
    mocks.featureToggles = {};
    ({ unmount } = renderDialog());

    expect(document.querySelector('[data-testid="settings-navigation-personal-context"]')).toBe(
      null,
    );
    expect(document.querySelector('[data-testid="settings-personal-context-input"]')).toBe(null);
  });

  it('shows the toggle off and the placeholder for a teacher without a personal context', () => {
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    const toggle = getByTestId('settings-personal-context-switch');
    const textarea = getByTestId('settings-personal-context-input') as HTMLTextAreaElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(textarea.value).toBe('');
    expect(textarea.placeholder).toBe('placeholder');
    expect(textarea.maxLength).toBe(20_000);
  });

  it('saves the whole personal context when the toggle changes, without closing the dialog', async () => {
    mocks.settings = { personalContext: { isEnabled: false, content: 'Mathe' } };
    const dialog = renderDialog();
    unmount = dialog.unmount;
    openPersonalContextSection();

    act(() => getByTestId('settings-personal-context-switch').click());
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { personalContext: { isEnabled: true, content: 'Mathe' } },
    });
    expect(mocks.setSettings).toHaveBeenCalledWith({
      personalContext: { isEnabled: true, content: 'Mathe' },
    });
    expect(dialog.onOpenChange).not.toHaveBeenCalled();
  });

  it('saves the text when the field loses focus', async () => {
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    typeContent('Ich unterrichte Englisch.');
    blurContent();
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { personalContext: { isEnabled: false, content: 'Ich unterrichte Englisch.' } },
    });
  });

  it('does not save while typing, only when the field loses focus', async () => {
    vi.useFakeTimers();
    try {
      ({ unmount } = renderDialog());
      openPersonalContextSection();

      typeContent('Ich unterrichte Physik.');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(mocks.updateUserSettingsAction).not.toHaveBeenCalled();

      blurContent();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(mocks.updateUserSettingsAction).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the text and shows the save error when saving fails', async () => {
    mockSaveFails();
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    typeContent('Klasse 8');
    blurContent();
    await flushPromises();

    expect((getByTestId('settings-personal-context-input') as HTMLTextAreaElement).value).toBe(
      'Klasse 8',
    );
    expect(mocks.setSettings).not.toHaveBeenCalled();
  });

  it('saves unsaved changes when the dialog closes', async () => {
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    typeContent('Klasse 7');
    await closeDialog();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { personalContext: { isEnabled: false, content: 'Klasse 7' } },
    });
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('does not show the error of an earlier save after reopening the dialog', async () => {
    vi.useFakeTimers();
    try {
      mockSaveFails();
      const dialog = renderDialog();
      unmount = dialog.unmount;
      openPersonalContextSection();
      // The save status shows each state for a minimum time.
      const waitForStatus = () => act(async () => void (await vi.advanceTimersByTimeAsync(1000)));

      typeContent('Klasse 9');
      blurContent();
      // Saving, then the error: each status stays visible for a minimum time.
      await waitForStatus();
      await waitForStatus();
      expect(document.body.textContent).toContain('save-error');

      dialog.rerender(false);
      dialog.rerender(true);
      await waitForStatus();

      expect(document.body.textContent).not.toContain('save-error');
      expect(document.querySelector('[data-testid="autosave-saved"]')).not.toBe(null);
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes the dialog and shows the save error toast when saving on close fails', async () => {
    mockSaveFails();
    const dialog = renderDialog();
    unmount = dialog.unmount;
    openPersonalContextSection();

    typeContent('Klasse 7');
    await closeDialog();

    expect(dialog.onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.toastError).toHaveBeenCalledWith('toasts.save-error');
  });
});

describe('SettingsDialog context generation', () => {
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.featureToggles = { isPersonalContextEnabled: true };
    mocks.settings = { personalContext: { isEnabled: false, content: '- Mathe' } };
    mocks.speechVoices = [];
    mockSaveSucceeds();
  });

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = '';
  });

  it('shows the loading state and disables the field while generating', async () => {
    const generation = deferred<unknown>();
    mocks.generatePersonalContextAction.mockReturnValue(generation.promise);
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    clickGenerate();

    const button = getByTestId('settings-personal-context-generate') as HTMLButtonElement;
    const textarea = getByTestId('settings-personal-context-input') as HTMLTextAreaElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(textarea.disabled).toBe(true);
    expect(mocks.generatePersonalContextAction).toHaveBeenCalledWith({ content: '- Mathe' });

    await act(async () => {
      generation.resolve({ success: true, value: '- Mathe\n- Klasse 8' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(button.disabled).toBe(false);
    expect(textarea.disabled).toBe(false);
  });

  it('replaces the text, saves it without changing the toggle and shows the success toast', async () => {
    mocks.generatePersonalContextAction.mockResolvedValue({
      success: true,
      value: '- Ich unterrichte Mathe',
    });
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    clickGenerate();
    await flushPromises();

    expect((getByTestId('settings-personal-context-input') as HTMLTextAreaElement).value).toBe(
      '- Ich unterrichte Mathe',
    );
    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { personalContext: { isEnabled: false, content: '- Ich unterrichte Mathe' } },
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('personal-context.generate-success');
  });

  it.each([
    ['PersonalContextNoSourceError', 'personal-context.generate-no-chats'],
    ['TokenPointsExceededError', 'rate-limit-error'],
    ['PersonalContextTooLongError', 'generic-error'],
    ['UnexpectedError', 'generic-error'],
  ])('keeps the text and shows the toast for %s', async (name, expectedToast) => {
    mocks.generatePersonalContextAction.mockResolvedValue({
      success: false,
      error: { name, message: 'failed', statusCode: 500 },
    });
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    clickGenerate();
    await flushPromises();

    expect((getByTestId('settings-personal-context-input') as HTMLTextAreaElement).value).toBe(
      '- Mathe',
    );
    expect(mocks.updateUserSettingsAction).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith(expectedToast);
    expect((getByTestId('settings-personal-context-generate') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('does not save a result that arrives after the dialog was unmounted', async () => {
    const generation = deferred<unknown>();
    mocks.generatePersonalContextAction.mockReturnValue(generation.promise);
    const dialog = renderDialog();
    openPersonalContextSection();

    clickGenerate();
    dialog.unmount();
    await act(async () => {
      generation.resolve({ success: true, value: '- Zu spät' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.updateUserSettingsAction).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('does not save a result that arrives after the dialog was closed', async () => {
    const generation = deferred<unknown>();
    mocks.generatePersonalContextAction.mockReturnValue(generation.promise);
    ({ unmount } = renderDialog());
    openPersonalContextSection();

    clickGenerate();
    await closeDialog();
    await act(async () => {
      generation.resolve({ success: true, value: '- Zu spät' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.updateUserSettingsAction).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalledWith('personal-context.generate-success');
  });
});
