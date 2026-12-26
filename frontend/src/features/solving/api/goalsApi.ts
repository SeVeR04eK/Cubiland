import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { Goal, GoalKind } from './types';

const PATH = '/progression/goals';

export const goalsQuery = () =>
  queryOptions({
    queryKey: ['goals'],
    queryFn: async ({ signal }) => (await apiRequest<{ items: Goal[] }>(PATH, { signal })).items,
  });

/** Sets the goal of this kind, or removes it without a target. */
export function saveGoal(kind: GoalKind, target: number | undefined): Promise<void> {
  const path = `${PATH}/${kind}`;
  return target === undefined
    ? apiRequest(path, { method: 'DELETE' })
    : apiRequest(path, { method: 'PUT', body: { target } });
}
