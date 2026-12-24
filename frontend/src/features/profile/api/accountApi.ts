import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

interface Account {
  email: string;
}

/** What only the user sees of the account. Signing out empties the cache, so the key needs no user. */
export const accountQuery = () =>
  queryOptions({
    queryKey: ['account'],
    queryFn: ({ signal }) => apiRequest<Account>('/auth/account', { signal }),
  });
