import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import type { TimeDistribution } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';

import { formatStep, formatTick, solvesPerSticker } from '../lib/chart';
import styles from './Distribution.module.css';

/** More stickers than this on top of each other make the page too long. */
const HIGHEST = 15;
/** Labels with more letters than this do not fit beside each other on a phone. */
const MOST_LETTERS = 40;

/** How many solves took how long, as piles of stickers. */
export function Distribution({ step_ms, ranges }: TimeDistribution) {
  const labels = ranges.map(
    ({ from_ms, to_ms }) => `${formatTick(from_ms, step_ms)}${to_ms === null ? '+' : ''}`,
  );
  const size = solvesPerSticker(Math.max(...ranges.map((range) => range.solve_count)), HIGHEST);

  return (
    <section aria-labelledby="distribution" className={styles.distribution}>
      <h2 id="distribution" className={styles.heading}>
        <Trans>Where your times land</Trans>
      </h2>
      <p className={styles.about}>
        {plural(size, {
          one: `One sticker is one solve, in steps of ${formatStep(step_ms)}.`,
          other: `One sticker is up to # solves, in steps of ${formatStep(step_ms)}.`,
        })}
      </p>
      <ol className={cx(styles.piles, labels.join('').length > MOST_LETTERS && styles.crowded)}>
        {ranges.map(({ from_ms, to_ms, solve_count }, index) => {
          const stickers = Math.ceil(solve_count / size);
          return (
            <li key={from_ms} className={styles.pile}>
              {Array.from({ length: stickers }, (_, sticker) => (
                <span
                  key={sticker}
                  // The fastest solve lies in the first pile.
                  className={cx(
                    styles.sticker,
                    index === 0 && sticker === stickers - 1 && styles.best,
                  )}
                />
              ))}
              <span aria-hidden="true" className={styles.label}>
                {labels[index]}
              </span>
              <span className="visually-hidden">
                {rangeOf(formatTick(from_ms, step_ms), to_ms && formatTick(to_ms, step_ms))}:{' '}
                {countOf(solve_count, 'solve')}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const rangeOf = (from: string, to: string | 0 | null) =>
  to ? t`${from} to ${to}` : t`${from} or more`;
