import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/api';

import { createQueryClient } from './queryClient';

describe('createQueryClient', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    [404, 1],
    [503, 3],
    [0, 3],
  ])('after status %i asks %i times in all', async (status, calls) => {
    const queryFn = vi.fn<() => Promise<never>>(() =>
      Promise.reject(new ApiError(status, 'CODE', 'Failed')),
    );
    const client = createQueryClient();
    // fetchQuery turns retries off by default, so observe the query instead.
    const observer = client
      .getQueryCache()
      .build(client, client.defaultQueryOptions({ queryKey: ['test'], queryFn }));
    const result = observer.fetch().catch(() => undefined);
    await vi.runAllTimersAsync();
    await result;

    expect(queryFn).toHaveBeenCalledTimes(calls);
  });
});
