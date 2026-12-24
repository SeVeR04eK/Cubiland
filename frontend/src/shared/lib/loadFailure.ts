import type { UseQueryResult } from '@tanstack/react-query';

/**
 * What a page needs to know when something it shows could not be loaded. The
 * failure lasts until the data is there, so that a page does not go back to
 * its loading state for every attempt.
 */
export function loadFailure(queries: UseQueryResult[]) {
  // Without data, a query is pending again as soon as it is loaded again.
  const isRetrying = queries.some((query) => query.isPending && query.isFetched);
  return {
    /** Data that is already here stays when a later refresh fails. */
    hasFailed: isRetrying || queries.some((query) => query.isError && !query.data),
    isRetrying,
    retry: () => {
      for (const query of queries) if (query.isError || query.isPaused) void query.refetch();
    },
  };
}
