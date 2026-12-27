import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useId } from 'react';
import { Link } from 'react-router';

import { splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { useAddressState } from '@/shared/lib/useAddressState';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink, Cube } from '@/shared/ui';

import type { Mark } from '../api/types';
import { type Algorithm, type AlgorithmGroup, groupsOf, shortNameOf } from '../lib/algorithms';
import { drawnCubeOf } from '../lib/lastLayer';
import { labelOf, stateOf } from '../lib/marks';
import { casePath } from '../lib/paths';
import { holdingOf, recognitionOf } from '../lib/recognition';
import type { CaseMarks } from '../model/useMarks';
import { useOwnAlgorithms } from '../model/useOwnAlgorithms';
import { CasePicture } from './CasePicture';
import { MarkChoice } from './MarkChoice';
import { MarkSign } from './MarkSign';
import styles from './PictureCases.module.css';
import type { CasesProps } from './PllCases';

/** The cases that are open at first: those that most people learn first. */
const FIRST = ['oll-27', 'f2l-4'];

/** Two groups of up to two cases stand side by side, in the place of one. */
function inBlocks(groups: AlgorithmGroup[]): AlgorithmGroup[][] {
  const blocks: AlgorithmGroup[][] = [];
  for (const group of groups) {
    const last = blocks.at(-1);
    const isSmall = group.algorithms.length <= 2;
    if (isSmall && last?.length === 1 && last[0]!.algorithms.length <= 2) last.push(group);
    else blocks.push([group]);
  }
  return blocks;
}

/**
 * Cases that are told apart by their pictures: those of OLL by the shape that is
 * already yellow, those of F2L by where the two pieces are. On a large screen the
 * chosen one lies on the mat beside them, with its moves.
 */
export function PictureCases({ algorithms, shown, marks, filter }: CasesProps) {
  const isPhone = usePhoneLayout();
  const id = useId();
  const [chosenId, choose] = useAddressState('case');
  // A space would make two ids of one.
  const headingId = (group: string) => `${id}-${group.replaceAll(' ', '-')}`;
  const chosen =
    algorithms.find((algorithm) => algorithm.id === chosenId) ??
    algorithms.find((algorithm) => FIRST.includes(algorithm.id)) ??
    algorithms[0]!;

  return (
    <div className={styles.columns}>
      <div
        data-ground="sheet"
        className={styles.sheet}
        {...(!isPhone && { role: 'radiogroup', 'aria-label': t`Case` })}
      >
        {filter}
        {inBlocks(groupsOf(algorithms)).map((block) => (
          <div key={block[0]!.name} className={styles.block}>
            {block.map(({ name, algorithms }) => (
              <section key={name} aria-labelledby={headingId(name)} className={styles.group}>
                <h2 id={headingId(name)} className={styles.heading}>
                  {name}
                </h2>
                <div className={styles.cases}>
                  {algorithms.map((algorithm) =>
                    isPhone ? (
                      <Link
                        key={algorithm.id}
                        to={casePath(algorithm, shown)}
                        className={styles.case}
                      >
                        <CasePicture algorithm={algorithm} />
                        <CaseNumber algorithm={algorithm} mark={marks?.of(algorithm.id)} />
                      </Link>
                    ) : (
                      <label
                        key={algorithm.id}
                        className={cx(styles.case, algorithm === chosen && styles.chosen)}
                      >
                        <input
                          type="radio"
                          name={id}
                          checked={algorithm === chosen}
                          className="visually-hidden"
                          onChange={() => choose(algorithm.id)}
                        />
                        <CasePicture algorithm={algorithm} chosen={algorithm === chosen} />
                        <CaseNumber algorithm={algorithm} mark={marks?.of(algorithm.id)} />
                      </label>
                    ),
                  )}
                </div>
              </section>
            ))}
          </div>
        ))}
      </div>
      {!isPhone && <ChosenCase algorithm={chosen} path={casePath(chosen, shown)} marks={marks} />}
    </div>
  );
}

/** Only the number is seen, because every case here has the name of the set. */
function CaseNumber({ algorithm, mark }: { algorithm: Algorithm; mark: Mark | undefined }) {
  return (
    <span className={styles.number}>
      {mark && <MarkSign mark={mark} />}
      <span className="visually-hidden">
        {algorithm.name}
        {mark && `, ${labelOf(stateOf(mark))}`}
      </span>
      <span aria-hidden="true">{shortNameOf(algorithm)}</span>
    </span>
  );
}

interface ChosenCaseProps {
  algorithm: Algorithm;
  path: string;
  marks: CaseMarks | undefined;
}

function ChosenCase({ algorithm, path, marks }: ChosenCaseProps) {
  const { set, name, nickname } = algorithm;
  const { moves } = useOwnAlgorithms().of(algorithm);

  return (
    <aside data-ground="mat" aria-label={t`Chosen case`} className={styles.panel}>
      <div className={styles.panelContent}>
        <div aria-live="polite">
          <h2 className={styles.name}>{name}</h2>
          {nickname && (
            <p className={styles.nickname}>
              <Trans>Also called {nickname}</Trans>
            </p>
          )}
          <Cube state={drawnCubeOf(algorithm)} className={styles.cube} />
          <p className={styles.moves}>
            {splitMoves(moves).map((move, index) => (
              <span key={index}>{move} </span>
            ))}
          </p>
          <p lang="en" className={styles.holding}>
            {set === 'OLL' ? holdingOf(algorithm) : recognitionOf(algorithm)}
          </p>
        </div>
        {marks && <MarkChoice algorithm={algorithm} marks={marks} className={styles.mark} />}
        <ButtonLink to={path} kind="secondary" className={styles.open}>
          <Trans>Open the case</Trans>
        </ButtonLink>
      </div>
    </aside>
  );
}
