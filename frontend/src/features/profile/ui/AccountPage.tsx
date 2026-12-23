import { useAuthStore } from '@/features/identity';
import { LessonActivity } from '@/features/learning';
import { ButtonLink, Card, WorkspacePage } from '@/shared/ui';

import styles from './Profile.module.css';

const MEMBER_SINCE = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });

/** The signed-in user's profile. */
export function AccountPage() {
  const user = useAuthStore((state) => state.user);
  // Signing out empties the store just before the guard leaves this page.
  if (!user) return null;

  return (
    <WorkspacePage title="Account details" subtitle="Your Cubiland account.">
      <Card as="section" title="Account information" headingLevel={2} className={styles.narrow}>
        <dl className={styles.details}>
          <div>
            <dt>Username</dt>
            <dd>{user.username}</dd>
          </div>
          <div>
            <dt>Display username</dt>
            <dd>{user.display_name}</dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{MEMBER_SINCE.format(new Date(user.created_at))}</dd>
          </div>
          <div className={styles.wide}>
            <dt>Bio</dt>
            <dd className={user.bio ? styles.bio : styles.empty}>
              {user.bio ?? 'You have not written a bio yet.'}
            </dd>
          </div>
        </dl>
        <div className={styles.actions}>
          <ButtonLink to="/account/edit">Edit profile</ButtonLink>
          <ButtonLink to="/settings" kind="secondary">
            Settings
          </ButtonLink>
        </div>
      </Card>
      <Card as="section" title="Your activity" headingLevel={2} className={styles.narrow}>
        <LessonActivity />
        <div className={styles.actions}>
          <ButtonLink to="/courses/progress" kind="secondary">
            Learning progress
          </ButtonLink>
        </div>
      </Card>
    </WorkspacePage>
  );
}
