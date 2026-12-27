import { queryOptions, useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** Parts of the product that the server switches on by a setting. */
interface Features {
  chat: boolean;
}

export const featuresQuery = () =>
  queryOptions({
    queryKey: ['features'],
    queryFn: ({ signal }) => apiRequest<Features>('/features', { signal }),
    // They change only when the server starts anew.
    staleTime: Infinity,
  });

/** Whether a part is on. Until the server has answered, it is not. */
export const useFeature = (name: keyof Features): boolean =>
  useQuery(featuresQuery()).data?.[name] ?? false;
