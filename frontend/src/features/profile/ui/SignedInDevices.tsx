import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { formatDayAndTime } from '@/shared/lib/formatDate';
import { LinkButton, Skeleton, toast } from '@/shared/ui';

import { endSession, type Session, sessionsQuery } from '../api/sessionsApi';
import styles from './AccountPage.module.css';

function deviceName({ browser, system }: Session): string {
  if (browser && system) return t`${browser} on ${system}`;
  return browser ?? (system ? t`A browser on ${system}` : t`Unknown device`);
}

/** Where the user is signed in, with a way to sign out there. */
export function SignedInDevices() {
  const sessions = useQuery(sessionsQuery());
  const headingRef = useRef<HTMLHeadingElement>(null);

  let content = <Skeleton width={260} />;
  if (sessions.data) {
    // The own device first; the others stay in the order of their last use.
    const devices = sessions.data.toSorted((a, b) => Number(b.is_current) - Number(a.is_current));
    content = (
      <ul className={styles.devices}>
        {devices.map((session) => (
          <Device
            key={session.id}
            session={session}
            onFocusLost={() => headingRef.current?.focus()}
          />
        ))}
      </ul>
    );
  } else if (sessions.isError) {
    content = (
      <p className={styles.notLoaded}>
        <Trans>
          Your devices could not be loaded.{' '}
          <LinkButton onClick={() => void sessions.refetch()}>Load again</LinkButton>
        </Trans>
      </p>
    );
  }

  return (
    <section aria-labelledby="devices">
      <h2 ref={headingRef} id="devices" tabIndex={-1} className={styles.heading}>
        <Trans>Signed-in devices</Trans>
      </h2>
      {content}
    </section>
  );
}

interface DeviceProps {
  session: Session;
  /** The button that had the focus goes with its device. */
  onFocusLost: () => void;
}

function Device({ session, onFocusLost }: DeviceProps) {
  const queryClient = useQueryClient();
  const rowRef = useRef<HTMLLIElement>(null);
  const name = deviceName(session);
  const end = useMutation({
    mutationFn: () => endSession(session.id),
    onSuccess: () => {
      if (rowRef.current?.contains(document.activeElement)) onFocusLost();
      queryClient.setQueryData(sessionsQuery().queryKey, (sessions) =>
        sessions?.filter(({ id }) => id !== session.id),
      );
      toast.success(t`${name} is signed out`);
    },
    onError: () => {
      toast.error(t`${name} could not be signed out`, { description: t`Try again in a moment.` });
    },
  });

  return (
    <li ref={rowRef} className={styles.device}>
      <span className={styles.value}>
        {name}
        <span className={styles.detail}>
          {session.is_current
            ? t`This device`
            : t`Last used ${formatDayAndTime(session.last_used_at)}`}
        </span>
      </span>
      {!session.is_current && (
        <LinkButton
          aria-label={t`Sign out ${name}`}
          aria-disabled={end.isPending}
          onClick={() => !end.isPending && end.mutate()}
        >
          <Trans>Sign out</Trans>
        </LinkButton>
      )}
    </li>
  );
}
