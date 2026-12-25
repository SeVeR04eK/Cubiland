import { Navigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import { drillOf, drillPath } from '../lib/drills';
import { type FinishedDrill, type ScrambleAttempt, useFinishedDrill } from '../model/finishedDrill';
import { ScramblesResult } from './ScramblesResult';

/** How a drill went. It opens at the end of the drill. */
export function DrillResultPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill ? `${drill.title}: result` : 'Practice');
  const finished = useFinishedDrill(drill);

  if (!drill || !finished) {
    return <Navigate to={drill ? drillPath(drill.slug) : '/practice'} replace />;
  }
  return <ScramblesResult drill={drill} finished={finished as FinishedDrill<ScrambleAttempt>} />;
}
