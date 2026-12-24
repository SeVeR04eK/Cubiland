import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useToastStore } from './toastStore';
import { useFailureMessage } from './useFailureMessage';

const messages = () => useToastStore.getState().toasts;

function renderFailure(hasFailed: boolean, retry = vi.fn()) {
  return renderHook(
    (props: { hasFailed: boolean; retry: () => void }) =>
      useFailureMessage({ title: 'Not loaded' }, props.hasFailed, props.retry),
    { initialProps: { hasFailed, retry } },
  );
}

describe('useFailureMessage', () => {
  beforeEach(() => useToastStore.setState({ toasts: [] }));

  it('shows the message for as long as there is a failure', () => {
    const retry = vi.fn();
    const { rerender } = renderFailure(false, retry);
    expect(messages()).toEqual([]);

    rerender({ hasFailed: true, retry });
    rerender({ hasFailed: true, retry: vi.fn() });
    expect(messages()).toMatchObject([
      { title: 'Not loaded', tone: 'error', action: { label: 'Try again' } },
    ]);

    rerender({ hasFailed: false, retry });
    expect(messages()).toEqual([]);
  });

  it('takes the message along when the page is left', () => {
    const { unmount } = renderFailure(true);

    unmount();

    expect(messages()).toEqual([]);
  });

  it('tries again with the newest function', () => {
    const [first, second] = [vi.fn(), vi.fn()];
    const { rerender } = renderFailure(true, first);
    rerender({ hasFailed: true, retry: second });

    act(() => messages()[0]?.action?.onSelect());

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
