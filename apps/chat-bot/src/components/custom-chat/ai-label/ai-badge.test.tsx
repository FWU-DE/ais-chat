// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

import { AiBadge } from './ai-badge';

function mountBadge(isAiSimulated: boolean) {
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root;

  act(() => {
    root = createRoot(container);
    root.render(
      <AiBadge isAiSimulated={isAiSimulated}>
        <span data-testid="avatar">Avatar</span>
      </AiBadge>,
    );
  });

  return {
    container,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('AiBadge', () => {
  const mounted: Array<() => void> = [];

  afterEach(() => {
    mounted.splice(0).forEach((unmount) => unmount());
  });

  it('shows the AI badge with an accessible text when the chat is AI-simulated', () => {
    const { container, unmount } = mountBadge(true);
    mounted.push(unmount);

    const badge = container.querySelector('[data-testid="ai-badge"]');
    expect(badge?.textContent).toContain('AI');
    expect(badge?.querySelector('[aria-hidden="true"]')?.textContent).toBe('AI');
    expect(container.querySelector('.sr-only')?.textContent).toBe('ai-simulated');
    expect(container.querySelector('[data-testid="avatar"]')).not.toBeNull();
  });

  it('renders only the avatar when the chat is not AI-simulated', () => {
    const { container, unmount } = mountBadge(false);
    mounted.push(unmount);

    expect(container.querySelector('[data-testid="ai-badge"]')).toBeNull();
    expect(container.querySelector('[data-testid="avatar"]')).not.toBeNull();
  });
});
