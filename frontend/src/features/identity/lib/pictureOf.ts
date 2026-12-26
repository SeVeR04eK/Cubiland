import { apiUrl } from '@/services/api';

import type { CurrentUser } from '../api/types';

/** Where the user's own picture is, or undefined if they have none. */
export function pictureOf(user: Pick<CurrentUser, 'avatar_media_id'>): string | undefined {
  return user.avatar_media_id ? apiUrl(`/media/${user.avatar_media_id}`) : undefined;
}
