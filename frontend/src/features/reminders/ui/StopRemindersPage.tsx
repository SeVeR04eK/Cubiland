import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { Navigate, useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, useFailureMessage } from '@/shared/ui';

import { stopReminders } from '../api/remindersApi';

/** Where the link in a reminder leads, /stop-reminders?code=… */
export function StopRemindersPage() {
  usePageTitle(t`Stop the reminders`);
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code');
  const stop = useMutation({ mutationFn: stopReminders });
  // They have been stopped before, or the link is not complete.
  const isUnknown =
    stop.error instanceof ApiError && (stop.error.status === 404 || stop.error.status === 422);
  useFailureMessage(
    { title: t`The reminders were not stopped` },
    stop.isError && !isUnknown,
    () => code && stop.mutate(code),
  );

  if (!code) return <Navigate to="/account" replace />;

  if (stop.isSuccess) {
    return (
      <MatPage
        cube="stuck"
        title={t`The reminders are off`}
        text={t`You get no more emails about lessons. You can turn them on again on your account page.`}
        actions={
          <ButtonLink to="/courses">
            <Trans>Go to the courses</Trans>
          </ButtonLink>
        }
      />
    );
  }

  if (isUnknown) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`This link stops nothing`}
        text={t`These reminders are off already. If you still get them, turn them off on your account page.`}
        actions={
          <ButtonLink to="/account">
            <Trans>Go to your account</Trans>
          </ButtonLink>
        }
      />
    );
  }

  // Not at once: some mail programs open every link before the reader does.
  return (
    <MatPage
      cube="stuck"
      title={t`Stop the lesson reminders?`}
      text={t`Your lessons and everything else stay as they are.`}
      actions={
        <>
          <Button
            loading={stop.isPending}
            loadingLabel={t`Stopping`}
            onClick={() => stop.mutate(code)}
          >
            <Trans>Stop the reminders</Trans>
          </Button>
          <ButtonLink to="/account" kind="secondary">
            <Trans>Change the days</Trans>
          </ButtonLink>
        </>
      }
    />
  );
}
