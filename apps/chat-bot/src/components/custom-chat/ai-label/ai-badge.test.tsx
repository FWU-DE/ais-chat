// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock('@/assets/ai-badge.svg', () => ({
  default: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
}));

import { AiBadge } from './ai-badge';

function mountBadge(isAiSimulated: boolean, labelId?: string) {
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root;

  act(() => {
    root = createRoot(container);
    root.render(
      <AiBadge isAiSimulated={isAiSimulated} labelId={labelId}>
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
    expect(badge?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('.sr-only')?.textContent).toBe('ai-simulated');
    expect(container.querySelector('[data-testid="avatar"]')).not.toBeNull();
  });

  it('sets the given id on the accessible text so it can be referenced', () => {
    const { container, unmount } = mountBadge(true, 'card-ai-label');
    mounted.push(unmount);

    expect(container.querySelector('#card-ai-label')?.textContent).toBe('ai-simulated');
  });

  it('renders the avatar without the badge when the chat is not AI-simulated', () => {
    const { container, unmount } = mountBadge(false);
    mounted.push(unmount);

    expect(container.querySelector('[data-testid="ai-badge"]')).toBeNull();
    expect(container.querySelector('[data-testid="avatar"]')).not.toBeNull();
  });
});
