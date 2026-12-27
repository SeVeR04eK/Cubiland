import { Trans } from '@lingui/react/macro';
import { Outlet } from 'react-router';

import { type Feature, useFeatureOnceKnown } from '@/services/features';

import { NotFoundPage } from './pages/NotFoundPage';

/** Layout route for pages that do not exist while a part of the product is off. */
export function RequireFeature({ name }: { name: Feature }) {
  const isOn = useFeatureOnceKnown(name);
  if (isOn === undefined) {
    return (
      <main>
        <p role="status" className="visually-hidden">
          <Trans>Loading the page</Trans>
        </p>
      </main>
    );
  }
  return isOn ? <Outlet /> : <NotFoundPage />;
}
