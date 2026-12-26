import { useEffect } from 'react';
import { useRouteError } from 'react-router';

import { reportError } from '@/services/errorReports';
import { Button, ButtonLink, MatPage } from '@/shared/ui';

// Shown when a route throws while rendering, so one broken screen does not
// blank the whole app.
export function RouteErrorPage() {
  const error = useRouteError();
  // The router catches the error, so that it does not reach the window.
  useEffect(() => reportError(error), [error]);

  return (
    <MatPage
      cube="stuck"
      title="The page got stuck"
      text="Something went wrong while loading it. Your saved solves and lessons are not affected."
      actions={
        <>
          <Button onClick={() => window.location.reload()}>Load it again</Button>
          <ButtonLink to="/" kind="secondary">
            Go to the overview
          </ButtonLink>
        </>
      }
    />
  );
}
