import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePageTitle } from './usePageTitle';

describe('usePageTitle', () => {
  it('names the page while it is shown', () => {
    const { rerender, unmount } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: undefined as string | undefined },
    });
    expect(document.title).toBe('Cubiland');

    rerender({ title: 'Notation' });
    expect(document.title).toBe('Notation · Cubiland');

    unmount();
    expect(document.title).toBe('Cubiland');
  });
});
