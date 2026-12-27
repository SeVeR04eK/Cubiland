import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Trash2 } from 'lucide-react';

import { useTimeDecimals } from '@/features/settings';
import { ShareButton } from '@/features/sharing';
import {
  BigTime,
  formatAverage,
  formatMeasured,
  formatResult,
  type Penalty,
  PenaltyButtons,
  type Solve,
  type SolveSource,
  stepTimes,
} from '@/features/solving';
import { splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { formatClock, formatDay, formatFullDay } from '@/shared/lib/formatDate';
import { type Puzzle, puzzleName, scrambledCube, titleFor } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, CubeNet, RecordTag, Skeleton, TextLink } from '@/shared/ui';

import { useAveragesOf } from '../model/useAveragesOf';
import styles from './SolveDetails.module.css';
import { SolveNotes } from './SolveNotes';
import { StepBars } from './StepBars';

interface SolveDetailsProps {
  solve: Solve;
  /** Which one it is in its session, if that is known. */
  number: number | undefined;
  sessionName: string | undefined;
  /** The cube of its session; unknown until that is loaded. */
  puzzle: Puzzle | undefined;
  /** More about it is on its way: its number, its session or whether it is the best. */
  isLoading: boolean;
  /** What the statistics are about. */
  source: SolveSource;
  /** Keeps the chosen session in the address. */
  search: string;
  isPersonalBest: boolean;
  onPenalty: (penalty: Penalty) => void;
  onDelete: () => void;
}

/** A solve in full, where its penalty can be corrected and the solve deleted. */
export function SolveDetails({
  solve,
  number,
  sessionName,
  puzzle,
  isLoading,
  source,
  search,
  isPersonalBest,
  onPenalty,
  onDelete,
}: SolveDetailsProps) {
  const decimals = useTimeDecimals();
  // On a phone it is a page of its own, without the averages.
  const isPhone = usePhoneLayout();
  const Heading = isPhone ? 'h1' : 'h2';
  const { penalty, scramble, solved_at } = solve;
  const steps = stepTimes(solve);
  const cube = scramble && puzzle ? scrambledCube(scramble, puzzle) : null;

  return (
    <article>
      <Heading>
        <BigTime text={formatResult(solve, decimals)} className={styles.time} />
      </Heading>
      {isLoading ? (
        <Skeleton width={248} height={24} className={styles.aboutShape} />
      ) : (
        <p className={styles.about}>
          {isPersonalBest && (
            <RecordTag>
              <Trans>Personal best</Trans>
            </RecordTag>
          )}
          <span className={styles.origin}>
            {sessionName && `${sessionName}, `}
            {number !== undefined && (
              <span className={styles.number}>
                <Trans>solve {number},</Trans>{' '}
              </span>
            )}
            <time dateTime={solved_at} className={styles.date}>
              <Trans>
                {formatDay(solved_at)} at {formatClock(solved_at)}
              </Trans>
            </time>
          </span>
        </p>
      )}
      {scramble && (
        <>
          {cube && <CubeNet state={cube} className={styles.net} />}
          <p className="visually-hidden">
            <Trans>Scramble: {scramble}</Trans>
          </p>
          {puzzle && !cube ? (
            <p aria-hidden="true" className={styles.sentence}>
              {scramble}
            </p>
          ) : (
            <p aria-hidden="true" className={styles.moves}>
              {splitMoves(scramble).map((move, index) => (
                <span key={index}>{move}</span>
              ))}
            </p>
          )}
        </>
      )}
      <div className={styles.actions}>
        <PenaltyButtons penalty={penalty} onChange={onPenalty} />
        <Button kind="secondary" size="small" icon={<Trash2 size={18} />} onClick={onDelete}>
          <Trans>Delete</Trans>
        </Button>
        {penalty !== 'DNF' && puzzle && (
          <ShareButton
            result={{
              title: isPersonalBest
                ? titleFor(puzzle, t`Personal best`)
                : t`${puzzleName(puzzle)} solve`,
              puzzle,
              isRecord: isPersonalBest,
              time: formatResult(solve, decimals),
              scramble,
              date: formatFullDay(solved_at),
            }}
          />
        )}
        {penalty !== 'NONE' && (
          <p className={styles.measured}>
            <Trans>The clock stopped at {formatMeasured(solve, decimals)}.</Trans>
          </p>
        )}
      </div>
      {steps.length > 0 && (
        <section aria-labelledby="steps" className={styles.part}>
          <h3 id="steps" className={styles.heading}>
            <Trans>Steps</Trans>
          </h3>
          <StepBars times={steps} />
        </section>
      )}
      <SolveNotes key={solve.id} solve={solve} puzzle={puzzle} />
      {!isPhone && <Averages solve={solve} source={source} search={search} />}
    </article>
  );
}

/** A component of its own, so that a phone does not load what it does not show. */
function Averages({
  solve,
  source,
  search,
}: Pick<SolveDetailsProps, 'solve' | 'source' | 'search'>) {
  const decimals = useTimeDecimals();
  const averages = useAveragesOf(solve, source);
  if (averages.length === 0) return null;

  return (
    <section aria-labelledby="averages" className={cx(styles.part, styles.averages)}>
      <h3 id="averages" className={styles.heading}>
        <Trans>Averages it belongs to</Trans>
      </h3>
      <ul>
        {averages.map(({ metric, label, value, role }) => (
          <li key={metric}>
            <span className={styles.average}>
              <Trans>Best {label}</Trans>
              {role && `, ${role}`}
            </span>
            <span className={styles.value}>{formatAverage(value, decimals)}</span>
            <TextLink to={`/statistics/${metric.toLowerCase()}${search}`}>
              <Trans>
                See solves<span className="visually-hidden"> of the best {label}</span>
              </Trans>
            </TextLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SolveDetailsLoading() {
  return (
    <div>
      <p role="status" className="visually-hidden">
        <Trans>Loading the solve</Trans>
      </p>
      <Skeleton className={styles.timeShape} />
      <Skeleton width={248} height={24} className={styles.aboutShape} />
      <Skeleton className={cx(styles.net, styles.netShape)} />
    </div>
  );
}
