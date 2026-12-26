import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

interface Account {
  email: string;
  /** Null as long as it is the password that the account was created with. */
  password_changed_at: string | null;
  /** A new address that waits for its link to be opened. */
  pending_email: string | null;
  /** Whether the way to the admin panel is shown. The API checks every request itself. */
  is_admin: boolean;
}

/** What only the user sees of the account. Signing out empties the cache, so the key needs no user. */
export const accountQuery = () =>
  queryOptions({
    queryKey: ['account'],
    queryFn: ({ signal }) => apiRequest<Account>('/auth/account', { signal }),
  });
