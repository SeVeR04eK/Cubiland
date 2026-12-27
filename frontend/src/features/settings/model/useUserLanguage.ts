import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useAuthStore } from '@/features/identity';
import { changeLanguage, isLanguage, language, LANGUAGE_CODES } from '@/shared/i18n';

import { timerSettingsQuery } from '../api/settingsApi';
import { useUpdateSettings } from './useUpdateSettings';

/**
 * Shows the app in the language of the user, and tells the server which one that is, so
 * that reminders are written in it. Only as soon as the settings are there: later the
 * page would be loaded again while someone solves.
 */
export function useUserLanguage(): void {
  const isSignedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data } = useQuery({ ...timerSettingsQuery(), enabled: isSignedIn });
  const { mutate } = useUpdateSettings();
  const isDone = useRef(false);

  useEffect(() => {
    if (!isSignedIn) isDone.current = false;
    if (!isSignedIn || !data || isDone.current) return;
    isDone.current = true;
    if (isLanguage(data.language)) changeLanguage(data.language);
    else if (data.language === null && LANGUAGE_CODES.length > 1) mutate({ language });
  }, [isSignedIn, data, mutate]);
}
