'use client';

import React from 'react';
import { PrismAsyncLight } from 'react-syntax-highlighter';
import { nightOwl } from 'react-syntax-highlighter/dist/esm/styles/prism';

// PrismAsyncLight is a class component, which React's server build cannot evaluate. This client
// component keeps it out of the server layer, where `markdown-code` is also rendered.
// Unlike `Prism`, it passes `undefined` to refractor, which throws, so untagged blocks use 'text'.
export function SyntaxHighlighter({
  language,
  customStyle,
  children,
}: {
  language: string | undefined;
  customStyle: React.CSSProperties;
  children: string;
}) {
  return (
    <PrismAsyncLight
      style={nightOwl}
      language={language ?? 'text'}
      PreTag="pre"
      customStyle={customStyle}
    >
      {children}
    </PrismAsyncLight>
  );
}
