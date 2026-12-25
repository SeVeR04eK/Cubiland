import { Navigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import { drillOf } from '../lib/drills';
import { SlowSolveDrill } from './SlowSolveDrill';
import { WhiteCrossDrill } from './WhiteCrossDrill';

/** A drill that is being done. */
export function DrillPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill?.title ?? 'Practice');

  switch (drill?.name) {
    case 'WHITE_CROSS':
      return <WhiteCrossDrill drill={drill} />;
    case 'SLOW_SOLVE':
      return <SlowSolveDrill drill={drill} />;
    default:
      return <Navigate to="/practice" replace />;
  }
}
