import { calculateMetric, DNF } from '@/features/solving';
import { averagesOf, type TrendPoint } from '@/features/statistics';

/** Seconds of a learner's first 64 solves, by the days since then. null is a DNF. */
const DAYS: readonly { ago: number; times: readonly (number | null)[] }[] = [
  { ago: 20, times: [95.45, 79.19, 81.03, 90.13, 85.81, 78.18, 83.11, 86.38, 78.4, 81.35, 83.07] },
  {
    ago: 15,
    times: [null, 82.25, 83.41, 86.7, 71.69, 82.54, 79.95, 80.2, 75.77, 79.69, 69.31, 81.67],
  },
  {
    ago: 11,
    times: [
      68.87, 79.69, 88.26, 73.41, 74.99, 84.13, 80.36, 74.13, 69.37, 68.87, 75.04, 84.35, 74.3,
    ],
  },
  { ago: 6, times: [74.66, 74.98, 75.35, 74.13, 70.75, 80.13, 62.88, 61.13, 66.31, 64.38, 69.94] },
  { ago: 3, times: [62.78, 64.81, 72.34, 69.3, 69.72, 64.83] },
  { ago: 1, times: [72.54, 75.77, null, 65.95, 66] },
  { ago: 0, times: [71.24, 61.88, 64.92, 58.41, 66.35, 63.07] },
];

/** The solves of the sample account as the statistics have them, up to today. */
export function sampleSolves(today = new Date()): TrendPoint[] {
  const solves = DAYS.flatMap(({ ago, times }) =>
    times.map((seconds, index) => ({
      time: seconds === null ? null : seconds * 1000,
      solvedAt: new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - ago,
        18,
        3 * index,
      ).toISOString(),
    })),
  );
  const results = solves.map(({ time }) => time ?? DNF);

  return solves.map(({ time, solvedAt }, index) => {
    const latest = results.slice(0, index + 1).reverse();
    return {
      first_solved_at: solvedAt,
      last_solved_at: solvedAt,
      solve_count: 1,
      dnf_count: time === null ? 1 : 0,
      mean_ms: time,
      best_ms: time,
      ...averagesOf((rule) => {
        const average = calculateMetric(latest, rule).current;
        if (average === null) return null;
        return average === DNF
          ? { is_dnf: true, time_ms: null }
          : { is_dnf: false, time_ms: average };
      }),
    };
  });
}
