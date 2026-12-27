import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';

import { TimerPreferences, timerSettingsQuery, useTimerPreferences } from '@/features/settings';
import { loadFailure } from '@/shared/lib/loadFailure';
import { tryTheme } from '@/shared/lib/theme';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage } from '@/shared/ui';

import styles from './SettingsPage.module.css';
import { SolvePreview } from './SolvePreview';

/** How the timer works, beside what that means for the next solve, and how the pages look. */
export function SettingsPage() {
  usePageTitle('Settings');
  const navigate = useNavigate();
  const isMounted = useMounted();
  const query = useQuery(timerSettingsQuery());
  const failure = loadFailure([query]);
  const form = useTimerPreferences(query.data);

  // The page shows a theme as soon as it is chosen, and the others once it is saved.
  const theme = form.values?.theme;
  useEffect(() => {
    tryTheme(theme);
    return () => tryTheme();
  }, [theme]);

  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="Your settings did not load"
        text="The timer works as before. Check your connection, then load them again."
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel="Loading" onClick={failure.retry}>
              Load again
            </Button>
            <ButtonLink to="/timer" kind="secondary">
              Open timer
            </ButtonLink>
          </>
        }
      />
    );
  }

  return (
    <main className={styles.page}>
      <SolvePreview settings={form.values}>
        <ButtonLink
          to="/timer"
          kind="secondary"
          size="small"
          onClick={async (event) => {
            // The timer has to run as this page says.
            if (!form.hasChanges && !form.isSaving) return;
            event.preventDefault();
            // The user may have gone somewhere else in the meantime.
            if ((await form.save()) && isMounted()) await navigate('/timer');
          }}
        >
          Try it
        </ButtonLink>
      </SolvePreview>
      <div data-ground="sheet" className={styles.sheet}>
        <TimerPreferences form={form} />
      </div>
    </main>
  );
}
