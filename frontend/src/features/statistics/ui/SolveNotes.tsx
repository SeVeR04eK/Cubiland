import { useState } from 'react';

import type { Solve } from '@/features/solving';
import { cubeStateFromMoves, spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { CubeNet, LinkButton } from '@/shared/ui';

import { readSolution, type Solution, solves } from '../lib/reconstruction';
import { turnsOf } from '../lib/solutionTexts';
import { NotesDialog } from './NotesDialog';
import styles from './SolveNotes.module.css';

/** What the user has written about a solve: a note and the moves of the solution. */
export function SolveNotes({ solve }: { solve: Solve }) {
  const { note, reconstruction, scramble, duration_ms } = solve;
  const [isWriting, setIsWriting] = useState(false);
  const solution = reconstruction === null ? null : readSolution(reconstruction);
  const isEmpty = note === null && reconstruction === null;

  return (
    <section aria-labelledby="notes" className={styles.notes}>
      <div className={styles.head}>
        <h3 id="notes" className={styles.heading}>
          Notes
        </h3>
        <LinkButton onClick={() => setIsWriting(true)}>
          {isEmpty ? (
            'Add notes or the solution'
          ) : (
            <>
              Edit <span className="visually-hidden">the notes</span>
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
            durationMs={duration_ms}
          />
        ))}
      <NotesDialog solve={solve} open={isWriting} onClose={() => setIsWriting(false)} />
    </section>
  );
}

interface SolutionStepsProps {
  solution: Solution;
  scramble: string | null;
  durationMs: number;
}

/** The steps of a solution. The cube shows what it looks like after the chosen one. */
function SolutionSteps({ solution, scramble, durationMs }: SolutionStepsProps) {
  const { steps, turnCount } = solution;
  const [chosen, setChosen] = useState(0);
  const done = steps.slice(0, chosen + 1).flatMap(({ moves }) => moves);

  return (
    <>
      <p className={styles.count}>
        {turnsOf(turnCount, durationMs)}
        {scramble && !solves(solution, scramble) && ' They do not solve this scramble.'}
      </p>
      <div className={styles.solution}>
        <ol aria-label="Solution" className={styles.steps}>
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
                {scramble ? (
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
        {scramble && (
          <CubeNet
            state={cubeStateFromMoves([scramble, ...done].join(' '))}
            className={styles.net}
          />
        )}
      </div>
    </>
  );
}
