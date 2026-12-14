'use client';

import React from 'react';

import type { ChatMessage } from '@/types/chat';

export type ConversationDownloadFile = {
  id: string;
  name: string;
  localUrl?: string;
  metadata?: Record<string, unknown> | null;
};

export type ConversationDownloadData = {
  messages: ChatMessage[];
  fileMapping: Map<string, ConversationDownloadFile[]>;
  createdAt: Date;
  conversationTitle?: string;
};

type ConversationDownloadContextValue = {
  data: ConversationDownloadData | undefined;
  setData: React.Dispatch<React.SetStateAction<ConversationDownloadData | undefined>>;
};

const ConversationDownloadContext = React.createContext<
  ConversationDownloadContextValue | undefined
>(undefined);

export function ConversationDownloadProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<ConversationDownloadData>();

  return (
    <ConversationDownloadContext value={{ data, setData }}>{children}</ConversationDownloadContext>
  );
}

export function useConversationDownload() {
  const context = React.useContext(ConversationDownloadContext);

  if (context === undefined) {
    throw new Error(
      'useConversationDownload can only be used inside a ConversationDownloadProvider',
    );
  }

  return context;
}
