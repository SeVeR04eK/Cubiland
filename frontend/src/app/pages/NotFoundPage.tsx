import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, MatPage } from '@/shared/ui';

export function NotFoundPage() {
  usePageTitle(t`Page not found`);
  return (
    <>
      {/* The server answers 200 for every address, so search engines have to be told. */}
      <meta name="robots" content="noindex" />
      <MatPage
        cube="lostCorner"
        title={t`This piece does not belong here`}
        text={t`The page you are looking for does not exist, or it has moved.`}
        actions={
          <>
            <ButtonLink to="/">
              <Trans>Go to the overview</Trans>
            </ButtonLink>
            <ButtonLink to="/timer" kind="secondary">
              <Trans>Open the timer</Trans>
            </ButtonLink>
          </>
        }
      />
    </>
  );
}
