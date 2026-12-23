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
  setSettings: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  settings: {} as UserSettings,
  speechVoices: [] as SpeechVoice[],
}));

vi.mock('next-intl', () => {
  const t = Object.assign((key: string) => key, { rich: (key: string) => key });
  return { useTranslations: () => t };
});

vi.mock('@/app/(authed)/(chat-bot)/actions', () => ({
  updateUserSettingsAction: mocks.updateUserSettingsAction,
}));

vi.mock('@/components/custom-chat/speech/speech-voice-preview-button', () => ({
  SpeechVoicePreviewButton: () => null,
}));

vi.mock('@/components/common/toast', () => ({
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
}));

vi.mock('@/components/providers/user-settings-provider', () => ({
  useUserSettings: () => ({
    settings: mocks.settings,
    setSettings: mocks.setSettings,
    speechVoices: mocks.speechVoices,
  }),
}));

import { SettingsDialog } from './settings-dialog';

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

function clickSpeechOnlySwitch() {
  act(() => getByTestId('settings-speech-only-switch').click());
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

describe('SettingsDialog autosave', () => {
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.settings = { defaultSpeechVoice: 'voice-1' };
    mocks.speechVoices = [{ name: 'voice-1', displayName: 'Stimme 1' } as SpeechVoice];
    mockSaveSucceeds();
  });

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = '';
  });

  it('saves a changed setting without closing the dialog and updates the provider', async () => {
    const dialog = renderDialog();
    unmount = dialog.unmount;

    clickSpeechOnlySwitch();
    await flushPromises();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledWith({
      settings: { defaultSpeechVoice: 'voice-1', defaultIsSpeechOnly: true },
    });
    expect(mocks.setSettings).toHaveBeenCalledWith({
      defaultSpeechVoice: 'voice-1',
      defaultIsSpeechOnly: true,
    });
    expect(dialog.onOpenChange).not.toHaveBeenCalled();
  });

  it('shows one save status in the dialog header', () => {
    ({ unmount } = renderDialog());

    expect(document.querySelectorAll('[data-testid="autosave-saved"]')).toHaveLength(1);
  });

  it('shows no toast when the dialog closes after everything was saved', async () => {
    ({ unmount } = renderDialog());

    clickSpeechOnlySwitch();
    await flushPromises();
    await closeDialog();

    expect(mocks.updateUserSettingsAction).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('keeps the change and does not update the provider when saving fails', async () => {
    mockSaveFails();
    ({ unmount } = renderDialog());

    clickSpeechOnlySwitch();
    await flushPromises();

    expect(getByTestId('settings-speech-only-switch').getAttribute('aria-checked')).toBe('true');
    expect(mocks.setSettings).not.toHaveBeenCalled();
  });

  it('does not show the error of an earlier save after reopening the dialog', async () => {
    vi.useFakeTimers();
    try {
      mockSaveFails();
      const dialog = renderDialog();
      unmount = dialog.unmount;
      // The save status shows each state for a minimum time.
      const waitForStatus = () => act(async () => void (await vi.advanceTimersByTimeAsync(1000)));

      clickSpeechOnlySwitch();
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

    clickSpeechOnlySwitch();
    await closeDialog();

    expect(dialog.onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.toastError).toHaveBeenCalledWith('toasts.save-error');
  });
});
