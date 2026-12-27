import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { authCubes } from './authCubes';
import { AuthPage } from './AuthPage';
import styles from './AuthPage.module.css';
import { EmailForm } from './EmailForm';

type LinkExpiredProps = Pick<
  Parameters<typeof EmailForm>[0],
  'send' | 'onSent' | 'explain' | 'children'
>;

/** An emailed link that the server did not accept, and the way to a new one. */
export function LinkExpired(props: LinkExpiredProps) {
  return (
    <AuthPage
      title={t`This link no longer works`}
      isNextStep
      // The API rejects expired, replaced and used links alike.
      lead={t`Links can be used once and stop working after a while. We can send you a new one.`}
      cube={authCubes.twisted}
      foot={
        <p className={styles.remark}>
          <Trans>One corner is twisted, so no sequence of moves can solve this cube.</Trans>
        </p>
      }
    >
      <EmailForm submitLabel={t`Send a new link`} {...props} />
    </AuthPage>
  );
}
