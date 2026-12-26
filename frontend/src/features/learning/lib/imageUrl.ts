import { apiUrl } from '@/services/api';

/** Where the picture of a lesson is: a file of this site, or one uploaded to the API. */
export function imageUrl(src: string): string {
  return src.startsWith('/media/') ? apiUrl(src) : src;
}
