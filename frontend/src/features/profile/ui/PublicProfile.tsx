import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';

import { type CurrentUser, useAuthStore } from '@/features/identity';
import { env } from '@/shared/config/env';
import { personPath } from '@/shared/lib/personPath';
import { LinkButton, Switch, TextLink, toast } from '@/shared/ui';

import { updateProfile } from '../api/profileApi';
import styles from './AccountPage.module.css';

/** Whether others see the profile, and what they see. */
export function PublicProfile({ user }: { user: CurrentUser }) {
  const updateUser = useAuthStore((state) => state.updateUser);
  const change = useMutation({
    mutationFn: (is_public: boolean) => updateProfile({ is_public }),
    onSuccess: updateUser,
    onError: () => {
      toast.error(t`Your profile was not changed`, {
        description: t`Check your connection, then try again.`,
      });
    },
  });
  const isPublic = change.isPending ? change.variables : user.is_public;
  const path = personPath(user.username);

  async function copyLink() {
    const link = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t`Link copied`);
    } catch {
      // Some browsers refuse it. The link can still be copied by hand.
      toast.error(t`The link was not copied`, { description: link });
    }
  }

  return (
    <section aria-labelledby="public-profile">
      <div className={styles.switchRow}>
        <h2 id="public-profile" className={styles.signOutHeading}>
          <Trans>Public profile</Trans>
        </h2>
        <Switch
          label={t`Public profile`}
          describedBy="public-profile-text"
          checked={isPublic}
          disabled={change.isPending}
          onChange={(checked) => change.mutate(checked)}
        />
      </div>
      <p id="public-profile-text" className={styles.explanation}>
        <Trans>
          If on, everyone can see your picture, names, bio, best times, stars and patterns, and you
          have a place on the <TextLink to="/community">leaderboards</TextLink> and in competitions.
          If off, only your <TextLink to="/community/friends">friends</TextLink> see your profile.
          Your email, sessions and other solves always stay private. The{' '}
          <TextLink to="/rules">community rules</TextLink> apply.
        </Trans>
      </p>
      {user.is_hidden && (
        <p className={styles.explanation}>
          <Trans>
            An administrator has hidden your profile, so others do not see it at the moment. If you
            think that this is wrong, write to{' '}
            <TextLink to={`mailto:${env.contactEmail}`}>{env.contactEmail}</TextLink>.
          </Trans>
        </p>
      )}
      <p className={styles.links}>
        <TextLink to={path}>
          <Trans>See your profile</Trans>
        </TextLink>
        {isPublic && !user.is_hidden && (
          <LinkButton onClick={() => void copyLink()}>
            <Trans>Copy the link</Trans>
          </LinkButton>
        )}
      </p>
    </section>
  );
}
