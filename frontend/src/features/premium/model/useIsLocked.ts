import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { useFeatureOnceKnown } from '@/services/features';

import { subscriptionQuery } from '../api/premiumApi';

/**
 * Whether what belongs to Premium is closed for this user, or undefined until that
 * is known. This only decides what the page offers: the API checks it again.
 */
export function useIsLocked(): boolean | undefined {
  const isOn = useFeatureOnceKnown('premium');
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const subscription = useQuery({ ...subscriptionQuery(), enabled: isOn === true && signedIn });

  if (isOn === undefined) return undefined;
  if (!isOn) return false;
  if (!signedIn) return true;
  // If it cannot be loaded, the rest of the page still can.
  return subscription.isPending ? undefined : !subscription.data;
}
