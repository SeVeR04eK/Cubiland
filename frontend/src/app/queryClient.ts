import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/services/api';

const MAX_RETRIES = 2;

/** Asking again does not change a 4xx answer, such as content that is missing. */
function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Avoid refetching the same data on every mount within a short window.
        staleTime: 30_000,
        retry: shouldRetry,
      },
    },
  });
}
