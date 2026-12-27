import { queryOptions, useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** Parts of the product that the server switches on by a setting. */
interface Features {
  chat: boolean;
  /** Some parts need a subscription. If this is off, all are free. */
  premium: boolean;
  /** Users can sign in with their Google account, next to an email and a password. */
  google_sign_in: boolean;
  /** A timer or a cube can be connected with Bluetooth. */
  bluetooth: boolean;
}

export const featuresQuery = () =>
  queryOptions({
    queryKey: ['features'],
    queryFn: ({ signal }) => apiRequest<Features>('/features', { signal }),
    // They change only when the server starts anew.
    staleTime: Infinity,
  });

export type Feature = keyof Features;

/** Whether a part is on. Until the server has answered, it is not. */
export const useFeature = (name: Feature): boolean => useFeatureOnceKnown(name) ?? false;

/** Whether a part is on, or undefined until the server has answered. */
export function useFeatureOnceKnown(name: Feature): boolean | undefined {
  const { data, isPending } = useQuery(featuresQuery());
  return isPending ? undefined : (data?.[name] ?? false);
}
