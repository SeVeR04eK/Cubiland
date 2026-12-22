import type { CurrentUser } from '@/features/identity';
import { apiRequest } from '@/services/api';

/** A partial update: omitted fields keep their value, a null bio clears it. */
export interface ProfileChanges {
  username?: string;
  display_name?: string;
  bio?: string | null;
}

export function updateProfile(changes: ProfileChanges): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/users/me', { method: 'PATCH', body: changes });
}
