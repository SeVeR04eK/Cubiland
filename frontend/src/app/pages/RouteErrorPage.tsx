import { Button, ButtonLink } from '@/shared/ui';

import { MatPage } from './MatPage';
import { StuckCube } from './StuckCube';

// Shown when a route throws while rendering, so one broken screen does not
// blank the whole app.
export function RouteErrorPage() {
  return (
    <MatPage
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
      picture={<StuckCube />}
    />
  );
}
