import { Navigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import { drillOf, drillPath } from '../lib/drills';
import {
  type CaseAttempt,
  type FinishedDrill,
  type ScrambleAttempt,
  useFinishedDrill,
} from '../model/finishedDrill';
import { CasesResult } from './CasesResult';
import { ScramblesResult } from './ScramblesResult';

/** How a drill went. It opens at the end of the drill. */
export function DrillResultPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill ? `${drill.title}: result` : 'Practice');
  const finished = useFinishedDrill(drill);

  if (!drill || !finished) {
    return <Navigate to={drill ? drillPath(drill.slug) : '/practice'} replace />;
  }
  // The drill decides what its attempts are.
  return drill.name === 'NAME_THE_CASE' ? (
    <CasesResult drill={drill} finished={finished as FinishedDrill<CaseAttempt>} />
  ) : (
    <ScramblesResult drill={drill} finished={finished as FinishedDrill<ScrambleAttempt>} />
  );
}
