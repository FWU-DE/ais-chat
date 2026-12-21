'use client';

import { createContext, type ReactNode, useContext, useState } from 'react';

type ChatImageLabels = {
  hiddenBadgeFileIds: ReadonlySet<string>;
  setBadgeVisible: (fileId: string, visible: boolean) => void;
};

// Shared chats render uploads without a label switch or a provider.
const ChatImageLabelsContext = createContext<ChatImageLabels>({
  hiddenBadgeFileIds: new Set(),
  setBadgeVisible: () => {},
});

export function ChatImageLabelsProvider({ children }: { children: ReactNode }) {
  const [hiddenBadgeFileIds, setHiddenBadgeFileIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  function setBadgeVisible(fileId: string, visible: boolean) {
    setHiddenBadgeFileIds((previous) => {
      const next = new Set(previous);
      if (visible) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }

  return (
    <ChatImageLabelsContext value={{ hiddenBadgeFileIds, setBadgeVisible }}>
      {children}
    </ChatImageLabelsContext>
  );
}

export function useChatImageLabels() {
  return useContext(ChatImageLabelsContext);
}
