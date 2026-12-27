import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { pictureOf, useAuthStore, useGoogleReturn } from '@/features/identity';
import { LessonActivity, useCourseList } from '@/features/learning';
import { LessonReminders, reminderQuery } from '@/features/reminders';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, toast } from '@/shared/ui';

import { sessionsQuery } from '../api/sessionsApi';
import styles from './AccountPage.module.css';
import { AccountDetails } from './AccountDetails';
import { ProfileMat } from './ProfileMat';
import { PublicProfile } from './PublicProfile';
import { SignedInDevices } from './SignedInDevices';
import { SigningOut } from './SigningOut';
import { YourData } from './YourData';

/** What the user has told about themself, their account and their lessons. */
export function AccountPage() {
  usePageTitle('Account');
  const user = useAuthStore((state) => state.user);
  const lessons = useCourseList();
  const reminder = useQuery(reminderQuery());
  const devices = useQuery(sessionsQuery());
  const fromGoogle = useGoogleReturn();
  useEffect(() => {
    if (fromGoogle !== 'failed') return;
    toast.error('That did not work with Google', { description: 'Try it again in a moment.' });
  }, [fromGoogle]);
  // Signing out empties the store just before the guard leaves this page.
  if (!user) return null;

  return (
    <main className={styles.page}>
      <ProfileMat name={user.display_name} picture={pictureOf(user)} username={user.username}>
        {user.bio && <p className={styles.bio}>{user.bio}</p>}
        <ButtonLink to="/account/edit" kind="secondary" className={styles.edit}>
          Edit profile
        </ButtonLink>
      </ProfileMat>
      <div data-ground="sheet" className={styles.sheet}>
        <AccountDetails username={user.username} isGoogleChosen={fromGoogle === 'connect'} />
        <PublicProfile user={user} />
        <section aria-labelledby="activity">
          <h2 id="activity" className={styles.heading}>
            Your activity
          </h2>
          <LessonActivity />
        </section>
        <LessonReminders headingClassName={styles.signOutHeading} />
        {/* Only once the lists above have their height, so that these buttons never move. */}
        {(!lessons.isPending || lessons.hasFailed) && !reminder.isLoading && (
          <>
            <SigningOut />
            <SignedInDevices />
            {!devices.isPending && <YourData isOwnerShown={fromGoogle === 'confirmed'} />}
          </>
        )}
      </div>
    </main>
  );
}
