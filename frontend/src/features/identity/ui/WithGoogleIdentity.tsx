import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';

import { TextLink } from '@/shared/ui';

import { googleIdentityQuery } from '../api/googleApi';
import { pathAfterSignIn } from '../lib/redirect';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import { GoogleButton } from './GoogleButton';

/** Shows a page that needs to know with which Google account the visitor has just come. */
export function WithGoogleIdentity({ children }: { children: (email: string) => ReactNode }) {
  const location = useLocation();
  const identity = useQuery(googleIdentityQuery());

  // Kept also after it has been used up, until the next page is there.
  if (identity.data) return children(identity.data.email);
  if (identity.isPending) {
    return (
      <AuthPage title={t`Continue with Google`} cube={authCubes.notation}>
        <p role="status" className="visually-hidden">
          <Trans>Loading</Trans>
        </p>
      </AuthPage>
    );
  }
  return (
    <AuthPage
      isNextStep
      title={t`Start again with Google`}
      lead={t`Cubiland knows for ten minutes who came from Google. Choose your account once more.`}
      cube={authCubes.twisted}
    >
      <div className={styles.again}>
        <GoogleButton purpose="SIGN_IN" returnTo={pathAfterSignIn(location)} />
        <TextLink to="/login">
          <Trans>Sign in with a password</Trans>
        </TextLink>
      </div>
    </AuthPage>
  );
}
