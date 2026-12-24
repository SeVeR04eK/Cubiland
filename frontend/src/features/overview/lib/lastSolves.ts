import { calculateMetric, DNF, METRICS, resultOf, type Solve } from '@/features/solving';

const AO12 = METRICS.find(({ metric }) => metric === 'AO12')!;

export interface LastSolve {
  id: string;
  /** Milliseconds with the penalty, or DNF. */
  result: number;
  isBest: boolean;
  /** From the slowest time at 0 to the fastest at 1; null without a time. */
  height: number | null;
}

export interface LastSolves {
  /** Oldest first. */
  solves: LastSolve[];
  /** Of all twelve; null with fewer solves. */
  average: number | null;
  /** On the scale of the solves; null without an average that has a time. */
  averageHeight: number | null;
}

/** Where the last solves stand beside each other, given newest first. */
export function lastSolvesOf(newestFirst: readonly Solve[]): LastSolves {
  const results = newestFirst.map(resultOf);
  const times = results.filter((result) => result !== DNF);
  const [fastest, slowest] = [Math.min(...times), Math.max(...times)];
  // Solves that all took as long stand in the middle.
  const heightOf = (time: number) =>
    slowest === fastest ? 0.5 : (slowest - time) / (slowest - fastest);

  const average = calculateMetric(results, AO12).current;
  // The first solve with the best time was the record; a later one only equals it.
  const best = times.length > 0 ? results.lastIndexOf(fastest) : -1;

  return {
    solves: newestFirst
      .map(({ id }, index) => ({
        id,
        result: results[index]!,
        isBest: index === best,
        height: results[index] === DNF ? null : heightOf(results[index]!),
      }))
      .reverse(),
    average,
    averageHeight: average === null || average === DNF ? null : heightOf(average),
  };
}
