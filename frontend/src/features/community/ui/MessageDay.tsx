import { t } from '@lingui/core/macro';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { accountQuery, pictureOf, useAuthStore } from '@/features/identity';
import { formatClock, formatDay } from '@/shared/lib/formatDate';
import { personPath } from '@/shared/lib/personPath';
import { Avatar, LinkButton } from '@/shared/ui';

import type { ChatMessage } from '../api/chatApi';
import type { MessageDay as Day } from '../lib/groupMessages';
import type { MessageQuestion } from './MessageActions';
import styles from './MessageDay.module.css';

interface MessageDayProps {
  day: Day;
  onAsk: (question: MessageQuestion) => void;
}

/** What was written on a day. */
export function MessageDay({ day, onAsk }: MessageDayProps) {
  const name = formatDay(day.at);
  return (
    <section>
      <h2 className={styles.day}>{name.charAt(0).toUpperCase() + name.slice(1)}</h2>
      {day.groups.map(({ person, messages }) => (
        <div key={messages[0]?.id} className={styles.group}>
          <Avatar name={person.display_name} picture={pictureOf(person)} size={40} />
          <div className={styles.messages}>
            <p className={styles.by}>
              <Link to={personPath(person.username)} className={styles.name}>
                {person.display_name}
              </Link>{' '}
              <time dateTime={messages[0]?.created_at} className={styles.time}>
                {formatClock(messages[0]?.created_at ?? day.at)}
              </time>
            </p>
            {messages.map((message) => (
              <Message key={message.id} message={message} onAsk={onAsk} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function Message({ message, onAsk }: { message: ChatMessage; onAsk: MessageDayProps['onAsk'] }) {
  const username = useAuthStore((state) => state.user?.username);
  const isAdmin = useQuery(accountQuery()).data?.is_admin === true;
  const isOwn = message.person.username === username;
  const kind = isOwn ? 'deleteOwn' : isAdmin ? 'delete' : 'report';
  const { display_name: name } = message.person;
  const labels = {
    deleteOwn: t`Delete this message`,
    delete: t`Delete this message of ${name}`,
    report: t`Report this message of ${name}`,
  };
  return (
    <div className={styles.message}>
      <p className={styles.text}>{message.text}</p>
      <LinkButton
        className={styles.action}
        aria-label={labels[kind]}
        onClick={() => onAsk({ kind, message })}
      >
        {kind === 'report' ? t`Report` : t`Delete`}
      </LinkButton>
    </div>
  );
}
