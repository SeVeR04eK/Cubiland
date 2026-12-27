import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';

import type { Solve } from '@/features/solving';
import { spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { type Puzzle, scrambledCube } from '@/shared/lib/puzzles';
import { CubeNet, LinkButton } from '@/shared/ui';

import { isUnsolved, readSolution, type Solution } from '../lib/reconstruction';
import { turnsOf } from '../lib/solutionTexts';
import { NotesDialog } from './NotesDialog';
import styles from './SolveNotes.module.css';

interface SolveNotesProps {
  solve: Solve;
  /** Unknown until its session is loaded. */
  puzzle: Puzzle | undefined;
}

/** What the user has written about a solve: a note and the moves of the solution. */
export function SolveNotes({ solve, puzzle }: SolveNotesProps) {
  const { note, reconstruction, scramble, duration_ms } = solve;
  const [isWriting, setIsWriting] = useState(false);
  const solution = reconstruction === null ? null : readSolution(reconstruction);
  const isEmpty = note === null && reconstruction === null;

  return (
    <section aria-labelledby="notes" className={styles.notes}>
      <div className={styles.head}>
        <h3 id="notes" className={styles.heading}>
          <Trans>Notes</Trans>
        </h3>
        <LinkButton onClick={() => setIsWriting(true)}>
          {isEmpty ? (
            t`Add notes or the solution`
          ) : (
            <>
              <Trans>
                Edit <span className="visually-hidden">the notes</span>
              </Trans>
            </>
          )}
        </LinkButton>
      </div>
      {note && <p className={styles.note}>{note}</p>}
      {solution &&
        // The API takes any text, also from another program.
        ('wrongMove' in solution ? (
          <p className={styles.note}>{reconstruction}</p>
        ) : (
          <SolutionSteps
            key={reconstruction}
            solution={solution}
            scramble={scramble}
            puzzle={puzzle}
            durationMs={duration_ms}
          />
        ))}
      <NotesDialog
        solve={solve}
        puzzle={puzzle}
        open={isWriting}
        onClose={() => setIsWriting(false)}
      />
    </section>
  );
}

interface SolutionStepsProps extends Pick<SolveNotesProps, 'puzzle'> {
  solution: Solution;
  scramble: string | null;
  durationMs: number;
}

/** The steps of a solution. The cube shows what it looks like after the chosen one. */
function SolutionSteps({ solution, scramble, puzzle, durationMs }: SolutionStepsProps) {
  const { steps, turnCount } = solution;
  const [chosen, setChosen] = useState(0);
  const done = steps.slice(0, chosen + 1).flatMap(({ moves }) => moves);
  const cube = scramble && puzzle ? scrambledCube([scramble, ...done].join(' '), puzzle) : null;

  return (
    <>
      <p className={styles.count}>
        {turnsOf(turnCount, durationMs)}{' '}
        {scramble &&
          puzzle &&
          isUnsolved(solution, scramble, puzzle) &&
          t`They do not solve this scramble.`}
      </p>
      <div className={styles.solution}>
        <ol aria-label={t`Solution`} className={styles.steps}>
          {steps.map(({ moves, name }, index) => {
            const text = (
              <>
                {name && <span className={styles.name}>{name}</span>}{' '}
                {moves.length > 0 && (
                  <span className={styles.moves}>{spacedMoves(moves.join(' '))}</span>
                )}
              </>
            );
            return (
              <li key={index}>
                {cube ? (
                  <button
                    type="button"
                    aria-pressed={index === chosen}
                    className={cx(styles.step, index === chosen && styles.chosen)}
                    onClick={() => setChosen(index)}
                  >
                    {text}
                  </button>
                ) : (
                  <div className={styles.step}>{text}</div>
                )}
              </li>
            );
          })}
        </ol>
        {cube && <CubeNet state={cube} className={styles.net} />}
      </div>
    </>
  );
}
