import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { pictureOf } from '@/features/identity';
import { formatRecentDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { personPath } from '@/shared/lib/personPath';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Avatar, Button, TextLink, toast } from '@/shared/ui';

import {
  deleteMessage,
  dismissReport,
  hiddenPeopleQuery,
  hidePerson,
  type ModeratedPerson,
  MODERATION,
  reportsQuery,
  unhidePerson,
} from '../api/moderationApi';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import styles from './ReportsPage.module.css';

/** What users find wrong with the profiles and messages of others, and the hidden profiles. */
export function ReportsPage() {
  usePageTitle('Reports');
  const queryClient = useQueryClient();
  const reports = useQuery(reportsQuery());
  const hidden = useQuery(hiddenPeopleQuery());
  const { hasFailed, ...failure } = loadFailure([reports, hidden]);
  const change = useMutation({
    mutationFn: ({ send }: { send: () => Promise<void>; done: string }) => send(),
    onSuccess: (_, { done }) => toast.success(done),
    onError: () => {
      toast.error('Nothing was changed', { description: 'Check your connection, then try again.' });
    },
    // Also after a failure, because someone else may have dealt with it.
    onSettled: () => queryClient.invalidateQueries({ queryKey: MODERATION }),
  });

  if (hasFailed) return <AdminFailure title="The reports did not load" {...failure} />;
  if (!reports.data || !hidden.data) return <AdminLoading what="the reports" />;

  return (
    <AdminPage>
      <h1 className={styles.title}>Reports</h1>
      {reports.data.length === 0 ? (
        <p className={styles.empty}>Nobody has reported anything.</p>
      ) : (
        <ul className={styles.list}>
          {reports.data.map(({ id, person, text, message, reported_by, created_at }) => (
            <li key={id} className={styles.item}>
              <Person person={person}>
                {message && <blockquote className={styles.quote}>{message.text}</blockquote>}
                <p className={styles.report}>{text}</p>
                <p className={styles.quiet}>
                  Reported by @{reported_by}, {formatRecentDay(created_at)}
                </p>
              </Person>
              <div className={styles.actions}>
                {message && (
                  <Button
                    size="small"
                    disabled={change.isPending}
                    aria-label={`Delete the message of ${person.display_name}`}
                    onClick={() =>
                      change.mutate({
                        send: () => deleteMessage(message.id),
                        done: 'Message deleted',
                      })
                    }
                  >
                    Delete message
                  </Button>
                )}
                <Button
                  size="small"
                  kind={message ? 'secondary' : 'primary'}
                  disabled={change.isPending}
                  aria-label={`Hide the profile of ${person.display_name}`}
                  onClick={() =>
                    change.mutate({
                      send: () => hidePerson(person.username),
                      done: `The profile of ${person.display_name} is hidden`,
                    })
                  }
                >
                  Hide profile
                </Button>
                <Button
                  size="small"
                  kind="secondary"
                  disabled={change.isPending}
                  aria-label={`Dismiss the report about ${person.display_name}`}
                  onClick={() =>
                    change.mutate({ send: () => dismissReport(id), done: 'Report dismissed' })
                  }
                >
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {hidden.data.length > 0 && (
        <section aria-labelledby="hidden">
          <h2 id="hidden" className={styles.heading}>
            Hidden profiles
          </h2>
          <ul className={styles.list}>
            {hidden.data.map((person) => (
              <li key={person.username} className={styles.item}>
                <Person person={person}>
                  {person.hidden_at && (
                    <p className={styles.quiet}>Hidden {formatRecentDay(person.hidden_at)}</p>
                  )}
                </Person>
                <div className={styles.actions}>
                  <Button
                    size="small"
                    kind="secondary"
                    disabled={change.isPending}
                    aria-label={`Show the profile of ${person.display_name} again`}
                    onClick={() =>
                      change.mutate({
                        send: () => unhidePerson(person.username),
                        done: `The profile of ${person.display_name} is no longer hidden`,
                      })
                    }
                  >
                    Show again
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AdminPage>
  );
}

function Person({ person, children }: { person: ModeratedPerson; children: ReactNode }) {
  return (
    <div className={styles.person}>
      <Avatar name={person.display_name} picture={pictureOf(person)} size={56} />
      <div className={styles.about}>
        <p className={styles.name}>{person.display_name}</p>
        <p className={styles.quiet}>
          {person.hidden_at ? (
            `@${person.username}`
          ) : (
            <TextLink to={personPath(person.username)}>@{person.username}</TextLink>
          )}
        </p>
        {person.bio && <p className={styles.bio}>{person.bio}</p>}
        {children}
      </div>
    </div>
  );
}
