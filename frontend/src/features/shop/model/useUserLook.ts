import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/identity';
import { FIRST_LOOK, setLook } from '@/shared/lib/look';

import { lookQuery } from '../api/shopApi';

/**
 * Shows the app in the look of the user, and visitors the first one. If it
 * cannot be loaded, the look that this browser remembers stays.
 */
export function useUserLook(): void {
  const status = useAuthStore((state) => state.status);
  const { data } = useQuery({ ...lookQuery(), enabled: status === 'authenticated' });

  useEffect(() => {
    if (status === 'anonymous') setLook(FIRST_LOOK);
    else if (data) setLook(data);
  }, [status, data]);
}
