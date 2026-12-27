import { useQuery } from '@tanstack/react-query';

import { formatTime, timesQuery } from '@/features/solving';
import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

/** For users without a solve. It is as long as most times are. */
const SAMPLE_MS = 58_410;

/** The time that shows how digits look: the best one of the user. */
export function useShownTime(): string {
  const { data } = useQuery(timesQuery(USUAL_PUZZLE));
  const single = data?.metrics.find(({ metric }) => metric === 'SINGLE')?.best;
  return formatTime(single?.time_ms ?? SAMPLE_MS);
}
