'use client';

import React from 'react';
import { PrismAsyncLight } from 'react-syntax-highlighter';
import { nightOwl } from 'react-syntax-highlighter/dist/esm/styles/prism';

// PrismAsyncLight is a class component, which React's server build cannot evaluate. This client
// component keeps it out of the server layer, where `markdown-code` is also rendered.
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
    <PrismAsyncLight style={nightOwl} language={language} PreTag="pre" customStyle={customStyle}>
      {children}
    </PrismAsyncLight>
  );
}
