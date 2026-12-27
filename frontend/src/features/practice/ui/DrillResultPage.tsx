import { t } from '@lingui/core/macro';
import { Navigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import { drillOf, drillPath } from '../lib/drills';
import {
  type CaseAttempt,
  type FinishedDrill,
  type ScrambleAttempt,
  type SlowCaseAttempt,
  type TimedAttempt,
  useFinishedDrill,
} from '../model/finishedDrill';
import { CasesResult } from './CasesResult';
import { ScramblesResult } from './ScramblesResult';
import { SlowestResult } from './SlowestResult';
import { TimesResult } from './TimesResult';

/** How a drill went. It opens at the end of the drill. */
export function DrillResultPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill ? t`${drill.title}: result` : t`Practice`);
  const finished = useFinishedDrill(drill);

  if (!drill || !finished) {
    return <Navigate to={drill ? drillPath(drill.slug) : '/practice'} replace />;
  }
  // The drill decides what its attempts are.
  switch (drill.name) {
    case 'NAME_THE_CASE':
      return <CasesResult drill={drill} finished={finished as FinishedDrill<CaseAttempt>} />;
    case 'ONE_ALGORITHM':
      return <TimesResult drill={drill} finished={finished as FinishedDrill<TimedAttempt>} />;
    case 'SLOWEST_CASES':
      return <SlowestResult drill={drill} finished={finished as FinishedDrill<SlowCaseAttempt>} />;
    default:
      return (
        <ScramblesResult drill={drill} finished={finished as FinishedDrill<ScrambleAttempt>} />
      );
  }
}
