import { METRICS } from '@/features/solving';

import type { AverageName, TrendPoint } from '../api/trends';

/** The averages of a trend, from the shortest to the longest. */
export const AVERAGES = METRICS.filter(({ metric }) => metric !== 'SINGLE').map((rule) => ({
  ...rule,
  name: rule.metric.toLowerCase() as AverageName,
}));

/** Every average of a point of a trend, each from its rule. */
export const averagesOf = (
  average: (rule: (typeof AVERAGES)[number]) => TrendPoint[AverageName],
): Pick<TrendPoint, AverageName> =>
  Object.fromEntries(AVERAGES.map((rule) => [rule.name, average(rule)])) as Pick<
    TrendPoint,
    AverageName
  >;
