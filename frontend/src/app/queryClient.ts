import { QueryClient } from '@tanstack/react-query';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Avoid refetching the same data on every mount within a short window.
        staleTime: 30_000,
      },
    },
  });
}
