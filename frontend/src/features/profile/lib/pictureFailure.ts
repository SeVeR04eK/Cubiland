import { ApiError } from '@/services/api';

/** What to say when the picture was not saved or removed. */
export function pictureFailure(error: unknown, done: 'saved' | 'removed'): string {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 413 || status === 422) return 'This picture was not accepted. Choose another one.';
  if (status === 429) return 'You have changed your picture often. Try again in an hour.';
  if (status === 503) return 'Pictures cannot be saved at the moment. Try again later.';
  return `The picture was not ${done}. Check your connection, then try again.`;
}
