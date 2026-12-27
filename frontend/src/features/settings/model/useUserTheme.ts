import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/identity';
import { setTheme } from '@/shared/lib/theme';

import { timerSettingsQuery } from '../api/settingsApi';

/**
 * Shows the app in the theme of the user, and to visitors in that of their
 * device. If it cannot be loaded, the one that this browser remembers stays.
 */
export function useUserTheme(): void {
  const status = useAuthStore((state) => state.status);
  const { data } = useQuery({ ...timerSettingsQuery(), enabled: status === 'authenticated' });

  useEffect(() => {
    if (status === 'anonymous') setTheme('DEVICE');
    else if (data) setTheme(data.theme);
  }, [status, data]);
}
