import { useMutation } from '@tanstack/react-query';
import { Navigate, useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, useFailureMessage } from '@/shared/ui';

import { stopReminders } from '../api/remindersApi';

/** Where the link in a reminder leads, /stop-reminders?code=… */
export function StopRemindersPage() {
  usePageTitle('Stop the reminders');
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code');
  const stop = useMutation({ mutationFn: stopReminders });
  // They have been stopped before, or the link is not complete.
  const isUnknown =
    stop.error instanceof ApiError && (stop.error.status === 404 || stop.error.status === 422);
  useFailureMessage(
    { title: 'The reminders were not stopped' },
    stop.isError && !isUnknown,
    () => code && stop.mutate(code),
  );

  if (!code) return <Navigate to="/account" replace />;

  if (stop.isSuccess) {
    return (
      <MatPage
        cube="stuck"
        title="The reminders are off"
        text="You get no more emails about lessons. You can turn them on again on your account page."
        actions={<ButtonLink to="/courses">Go to the courses</ButtonLink>}
      />
    );
  }

  if (isUnknown) {
    return (
      <MatPage
        cube="lostCorner"
        title="This link stops nothing"
        text="These reminders are off already. If you still get them, turn them off on your account page."
        actions={<ButtonLink to="/account">Go to your account</ButtonLink>}
      />
    );
  }

  // Not at once: some mail programs open every link before the reader does.
  return (
    <MatPage
      cube="stuck"
      title="Stop the lesson reminders?"
      text="Your lessons and everything else stay as they are."
      actions={
        <>
          <Button
            loading={stop.isPending}
            loadingLabel="Stopping"
            onClick={() => stop.mutate(code)}
          >
            Stop the reminders
          </Button>
          <ButtonLink to="/account" kind="secondary">
            Change the days
          </ButtonLink>
        </>
      }
    />
  );
}
