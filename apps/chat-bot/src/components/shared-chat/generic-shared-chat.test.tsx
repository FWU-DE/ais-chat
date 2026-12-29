// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useChatImageLabels } from '../chat/chat-image-labels';
import GenericSharedChat, { type SharedChatViewProps } from './generic-shared-chat';

// The chat shell is covered by its own flows; this test only needs what renders inside it.
vi.mock('../chat/messages', () => ({
  Messages: ({ messageFileMapping }: { messageFileMapping?: Map<string, unknown[]> }) => (
    <>
      <LabelProbe />
      <span data-testid="restored-files">{JSON.stringify([...(messageFileMapping ?? [])])}</span>
    </>
  ),
}));
vi.mock('@/components/chat/shared-header-bar', () => ({ SharedChatHeader: () => null }));
vi.mock('@/components/chat/chat-input-box', () => ({ ChatInputBox: () => null }));
vi.mock('@/components/common/expired-chat-modal', () => ({ default: () => null }));
vi.mock('@/components/chat/initial-content-display', () => ({
  InitialChatContentDisplay: () => null,
}));
const loadHistory = vi.hoisted(() => vi.fn());
vi.mock('@/app/api/shared-chat/actions', () => ({
  loadSharedChatConversationMessagesAction: loadHistory,
}));
vi.mock('@/hooks/use-session-storage-state', () => ({
  useSessionStorageState: () => ['11111111-1111-4111-8111-111111111111', vi.fn()],
  readSessionStorage: () => null,
}));
vi.mock('@/hooks/use-auto-scroll', () => ({
  useAutoScroll: () => ({ scrollRef: { current: null }, reactivateAutoScrolling: vi.fn() }),
}));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));

function LabelProbe() {
  const { hiddenBadgeFileIds, setBadgeVisible } = useChatImageLabels();
  return (
    <button
      data-testid="probe"
      onClick={() => {
        setBadgeVisible('file_1', false);
      }}
    >
      {hiddenBadgeFileIds.size}
    </button>
  );
}

const baseProps = {
  headerT: ((key: string) => key) as never,
  entity: {
    id: 'entity-1',
    name: 'Entity',
    description: '',
    isAiSimulated: false,
    startedAt: new Date('2026-01-01'),
    expiredAt: new Date('2099-01-01'),
    manuallyStoppedAt: null,
    maxUsageTimeLimit: 60,
  },
  inviteCode: 'invite-code',
  sharedEntityType: 'character',
  chat: {
    messages: [{ id: 'm1', role: 'user', content: 'Hallo' }],
    uiMessages: [{ id: 'm1', role: 'user', content: 'Hallo' }],
    setMessages: vi.fn(),
    input: '',
    handleInputChange: vi.fn(),
    handleSubmit: vi.fn(),
    reload: vi.fn(),
    stop: vi.fn(),
    status: 'ready',
    error: undefined,
    activitySteps: [],
  },
  dialogStartMode: 'derived',
  isSpeechModelEnabled: false,
  speechOnly: false,
  generateSpeechStreamFn: vi.fn(),
} as unknown as SharedChatViewProps;

describe('GenericSharedChat AI label', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    loadHistory.mockResolvedValue({
      success: true,
      value: { messages: [], filesByMessageId: [] },
    });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });

  it('remembers which generated images a student removed the AI label from', async () => {
    await act(async () => root.render(<GenericSharedChat {...baseProps} />));

    const probe = () => container.querySelector<HTMLButtonElement>('[data-testid="probe"]')!;
    expect(probe().textContent).toBe('0');

    await act(async () => probe().click());

    expect(probe().textContent).toBe('1');
  });
  it('restores generated images with the marker the AI label needs after a reload', async () => {
    loadHistory.mockResolvedValue({
      success: true,
      value: {
        messages: [{ id: 'a1', role: 'assistant', content: 'Bild' }],
        filesByMessageId: [
          {
            messageId: 'a1',
            files: [
              { id: 'gen', name: 'gen.png', type: 'png', size: 1, isGeneratedImage: true },
              { id: 'up', name: 'up.png', type: 'png', size: 1, isGeneratedImage: false },
            ],
          },
        ],
      },
    });

    await act(async () => root.render(<GenericSharedChat {...baseProps} />));
    await act(async () => {});

    const restored = JSON.parse(
      container.querySelector('[data-testid="restored-files"]')!.textContent ?? '[]',
    ) as [string, { id: string; metadata: unknown; isGeneratedImage?: boolean }[]][];
    const files = restored[0]![1];

    expect(files.find((file) => file.id === 'gen')?.metadata).toEqual({ generatedImage: true });
    expect(files.find((file) => file.id === 'up')?.metadata).toBeNull();
    expect(files.every((file) => file.isGeneratedImage === undefined)).toBe(true);
  });
});
