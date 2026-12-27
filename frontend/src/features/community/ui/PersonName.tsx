import { Trans } from '@lingui/react/macro';
import { Link } from 'react-router';

import { pictureOf } from '@/features/identity';
import { personPath } from '@/shared/lib/personPath';
import { Avatar } from '@/shared/ui';

import type { Person } from '../api/leaderboardApi';
import styles from './PersonName.module.css';

/** Someone in a list, with the way to their profile. */
export function PersonName({ person, isYou = false }: { person: Person; isYou?: boolean }) {
  return (
    <span className={styles.person}>
      <Avatar name={person.display_name} picture={pictureOf(person)} size={40} />
      <span className={styles.names}>
        <Link to={personPath(person.username)} className={styles.name}>
          {person.display_name}
        </Link>
        <span className={styles.username}>
          @{person.username}
          {isYou && <Trans>, you</Trans>}
        </span>
      </span>
    </span>
  );
}
