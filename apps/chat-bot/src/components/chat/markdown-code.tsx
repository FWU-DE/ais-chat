import React from 'react';
import { type ExtraProps } from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { nightOwl } from 'react-syntax-highlighter/dist/cjs/styles/prism';

import { getCodeTitle } from '@/utils/code-blocks';
import { cn } from '@/utils/tailwind';

import CopyToClipboardButton from '../common/clipboard-button';
import DownloadCodeButton from './download-code-button';

export function MarkdownCode({
  className,
  children,
  node,
  ...props
}: React.ComponentProps<'code'> & ExtraProps) {
  const rawText = String(children);
  const sanitizedText = rawText.replace(/\n$/, '');
  // remark only treats the fence info's first word as the language; without one, an attribute
  // like `title="…"` ends up split across the className and `data.meta` — rejoin them to get
  // back the original info string before parsing the title.
  const rawToken = /language-(.*)/.exec(className || '')?.[1];
  const info = [rawToken, node?.data?.meta].filter(Boolean).join(' ');
  const title = getCodeTitle(info);

  const language = rawToken && /^[\w-]+$/.test(rawToken) ? rawToken : undefined;
  // A missing language class means either inline code or an untagged fenced block. Fenced
  // blocks always get a trailing newline appended to their raw text (even single-line ones),
  // while inline code never does, so check the raw (pre-stripped) text for that trailing
  // newline instead of checking the sanitized text for an internal one.
  const isInlineCode = language === undefined && !rawText.endsWith('\n');

  if (isInlineCode) {
    return (
      <code className={cn(className, 'wrap-break-word bg-main-200 px-0.5 text-wrap text-sm')}>
        {children}
      </code>
    );
  }

  return (
    <div className="flex flex-col pt-2 pb-[6.5rem] text-sm max-w-full">
      <div className="sticky top-0 flex items-center justify-center bg-muted py-2 px-2 gap-2">
        <span className="min-w-0 grow truncate">
          {[language, title].filter(Boolean).join(' – ')}
        </span>
        <div
          data-copy-exclude
          className="shrink-0 flex items-center gap-1 [&_button]:hover:bg-foreground/10"
        >
          <DownloadCodeButton code={sanitizedText} language={rawToken} title={title} />
          <CopyToClipboardButton text={sanitizedText} size="icon-sm" />
        </div>
      </div>
      <SyntaxHighlighter
        // @ts-expect-error wrong typing
        style={nightOwl}
        language={language}
        PreTag="pre"
        {...props}
        customStyle={{
          overflowX: 'auto',
          margin: '0rem',
          // offsets the wrapper's padding so the sticky header scrolls out before a lone header row remains
          marginBottom: '-6rem',
        }}
      >
        {sanitizedText}
      </SyntaxHighlighter>
    </div>
  );
}
