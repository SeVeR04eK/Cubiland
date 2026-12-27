import { t } from '@lingui/core/macro';
import { Navigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import { drillOf } from '../lib/drills';
import { NameTheCaseDrill } from './NameTheCaseDrill';
import { OneAlgorithmDrill } from './OneAlgorithmDrill';
import { SlowestCasesDrill } from './SlowestCasesDrill';
import { SlowSolveDrill } from './SlowSolveDrill';
import { WhiteCrossDrill } from './WhiteCrossDrill';

/** A drill that is being done. */
export function DrillPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill?.title ?? t`Practice`);

  switch (drill?.name) {
    case 'NAME_THE_CASE':
      return <NameTheCaseDrill drill={drill} />;
    case 'ONE_ALGORITHM':
      return <OneAlgorithmDrill drill={drill} />;
    case 'SLOWEST_CASES':
      return <SlowestCasesDrill drill={drill} />;
    case 'WHITE_CROSS':
      return <WhiteCrossDrill drill={drill} />;
    case 'SLOW_SOLVE':
      return <SlowSolveDrill drill={drill} />;
    default:
      return <Navigate to="/practice" replace />;
  }
}
