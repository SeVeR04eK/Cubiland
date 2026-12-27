import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { ArrowLeft, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { cubeStateFromMoves, spacedMoves, splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import {
  Button,
  ButtonLink,
  createMovePlayer,
  Cube,
  MatPage,
  type MovePlayer,
  TextLink,
  topPath,
  TurningCube,
  type TurningCubeHandle,
} from '@/shared/ui';

import {
  type Algorithm,
  ALGORITHMS,
  algorithmWithId,
  shortNameOf,
  withMoves,
} from '../lib/algorithms';
import { arrowOutline } from '../lib/arrows';
import { learningTextOf, othersTitleOf, setUpOf, summaryOf, titleOf } from '../lib/describe';
import { drawnCube, drawnCubeOf, lastLayerOf, movesOnCube } from '../lib/lastLayer';
import { casePath, drillPath, listPath } from '../lib/paths';
import { recognitionOf } from '../lib/recognition';
import { useMarks } from '../model/useMarks';
import { useOwnAlgorithms } from '../model/useOwnAlgorithms';
import styles from './AlgorithmPage.module.css';
import { Attempts } from './Attempts';
import { CasePicture } from './CasePicture';
import { MarkChoice } from './MarkChoice';
import { WayChoice } from './WayChoice';

/** One case: how it looks, how to spot it, and its moves. */
export function AlgorithmPage() {
  const { caseId } = useParams();
  const algorithm = algorithmWithId(caseId);
  usePageTitle(algorithm && titleOf(algorithm));

  if (!algorithm) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`There is no such case`}
        text={t`The address may have a typing error. The lists have all cases there are.`}
        actions={
          <ButtonLink to="/algorithms">
            <Trans>See all algorithms</Trans>
          </ButtonLink>
        }
      />
    );
  }
  // Another case begins with a cube and a player of its own.
  return <Case key={algorithm.id} algorithm={algorithm} />;
}

function Case({ algorithm: usual }: { algorithm: Algorithm }) {
  const isPhone = usePhoneLayout();
  const [params] = useSearchParams();
  const marks = useMarks();
  const own = useOwnAlgorithms();
  const { moves } = own.of(usual);
  const algorithm = useMemo(() => withMoves(usual, moves), [usual, moves]);
  const { cube, watched, isPlaying, watch } = useWatchedMoves(algorithm);
  const { id, name, set, group } = algorithm;
  const others = ALGORITHMS.filter((other) => other.group === group && other.id !== id);
  const summary = summaryOf(algorithm);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        {!isPhone && (
          <Link to={listPath(id, params.toString())} className={styles.back}>
            <ArrowLeft aria-hidden="true" size={18} />
            {set}
          </Link>
        )}
        <div className={styles.head}>
          <h1 className={styles.name}>{name}</h1>
          <p className={styles.summary}>{summary}</p>
        </div>
        <TurningCube
          ref={cube}
          initial={{ state: drawnCubeOf(algorithm) }}
          shadow
          label={watched ? t`${name} while its moves are done` : t`${name} before its moves`}
          className={styles.cube}
        >
          {!watched && <Arrows algorithm={algorithm} />}
        </TurningCube>
        <div className={styles.actions}>
          <ButtonLink to={drillPath(algorithm)}>
            {/* "OLL 27" leaves no room for the button beside it. */}
            {isPhone && set !== 'PLL' ? t`Practise it` : t`Practise ${name}`}
          </ButtonLink>
          <Button
            kind="secondary"
            icon={isPlaying ? <Pause size={20} /> : <Play size={20} />}
            className={styles.watch}
            onClick={watch}
          >
            {isPlaying ? t`Pause` : isPhone ? t`Watch` : t`Watch the moves`}
          </Button>
          {isPhone && watched && (
            <p aria-hidden="true" className={styles.now}>
              {watched.move}
            </p>
          )}
        </div>
        {!isPhone && (
          <section className={styles.others}>
            <h2 lang="en" className={styles.othersTitle}>
              {othersTitleOf(algorithm)}
            </h2>
            <ul className={styles.otherCases}>
              {others.map((other) => (
                <li key={other.id}>
                  <Link to={casePath(other, params)} className={styles.other}>
                    <CasePicture algorithm={other} />
                    {shortNameOf(other)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <section>
          <div className={styles.movesHead}>
            <h2 className={styles.title}>
              <Trans>The moves</Trans>
            </h2>
            {marks && <MarkChoice algorithm={algorithm} marks={marks} />}
          </div>
          <Moves algorithm={algorithm} current={watched?.index} isLoading={own.isLoading} />
          {algorithm.ways.length > 1 && <WayChoice algorithm={algorithm} own={own} />}
        </section>
        <section>
          <h2 className={styles.title}>
            <Trans>How to spot it</Trans>
          </h2>
          <Sides algorithm={usual} isPhone={isPhone} />
          <p lang="en" className={styles.note}>
            {recognitionOf(usual)}
          </p>
        </section>
        <SetUp algorithm={algorithm} />
        {!isPhone && <Attempts caseId={id} />}
        <Neighbours algorithm={usual} params={params} />
      </div>
    </main>
  );
}

/** The cube that does the moves, and the move it has come to. */
function useWatchedMoves(algorithm: Algorithm) {
  const cube = useRef<TurningCubeHandle>(null);
  const player = useRef<MovePlayer>(null);
  const moves = useMemo(() => movesOnCube(algorithm), [algorithm]);
  const [index, setIndex] = useState<number>();
  const [isPlaying, setIsPlaying] = useState(false);
  const [begunWith, setBegunWith] = useState(moves);

  // Other moves begin with the cube before them, as at the first visit. Until this
  // render ends, the index still is one of the moves before.
  const isOther = begunWith !== moves;
  if (isOther) {
    setBegunWith(moves);
    setIndex(undefined);
    setIsPlaying(false);
  }

  useEffect(() => {
    const created = createMovePlayer(moves, {
      begin: 0,
      show: (pose) => cube.current?.show({ ...pose, state: drawnCube(algorithm, pose.state) }),
      onSelect: setIndex,
      onPlaying: setIsPlaying,
    });
    player.current = created;
    return () => created.stop();
  }, [algorithm, moves]);

  return {
    cube,
    isPlaying,
    watched: isOther || index === undefined ? undefined : { index, move: moves[index]!.move },
    watch() {
      if (isPlaying) {
        player.current?.pause();
        return;
      }
      setIndex((current) => current ?? 0);
      player.current?.play();
    },
  };
}

/** Where the pieces go. They lie on the top until the first move. */
function Arrows({ algorithm }: { algorithm: Algorithm }) {
  const { arrows } = lastLayerOf(algorithm);
  if (arrows.length === 0) return null;
  return <path d={arrows.map((arrow) => topPath(arrowOutline(arrow))).join('')} fill="#0b0c0e" />;
}

interface MovesProps {
  algorithm: Algorithm;
  /** The move that the cube does. */
  current?: number;
  isLoading: boolean;
}

/**
 * The moves in the parts to learn them in. The other algorithms of the case lie
 * behind them unseen, so that nothing below moves when another one is chosen.
 */
function Moves({ algorithm, current, isLoading }: MovesProps) {
  return (
    <div className={styles.ways}>
      {algorithm.ways.map((way) => {
        const isShown = way.moves === algorithm.moves && !isLoading;
        return (
          <div
            key={way.moves}
            aria-hidden={!isShown}
            className={cx(styles.way, !isShown && styles.unseen)}
          >
            <Parts parts={way.parts.map(splitMoves)} current={isShown ? current : undefined} />
            <p lang="en" className={styles.note}>
              {learningTextOf(way)}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Parts({ parts, current }: { parts: string[][]; current?: number }) {
  return (
    <p className={styles.parts}>
      {parts.map((part, index) => {
        const before = parts.slice(0, index).flat().length;
        return (
          <span key={index} className={styles.part}>
            {part.map((move, place) => (
              <span
                key={place}
                className={cx(styles.move, before + place === current && styles.current)}
              >
                {move}{' '}
              </span>
            ))}
          </span>
        );
      })}
    </p>
  );
}

const VIEWS = [
  { side: 'front', label: t`From the front`, turn: '' },
  { side: 'right', label: t`From the right`, turn: 'y' },
  { side: 'back', label: t`From the back`, turn: 'y2' },
  { side: 'left', label: t`From the left`, turn: "y'" },
];

/** The case from all sides. A phone has room for three, and the back is the hardest to see. */
function Sides({ algorithm, isPhone }: { algorithm: Algorithm; isPhone: boolean }) {
  const state = drawnCubeOf(algorithm);

  return (
    <ul className={styles.sides}>
      {VIEWS.filter(({ side }) => !(isPhone && side === 'back')).map(({ side, label, turn }) => (
        <li key={side}>
          <Cube
            state={cubeStateFromMoves(turn, state)}
            ground={algorithm.set === 'F2L' ? 'mat' : 'sheet'}
            className={styles.side}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

function SetUp({ algorithm }: { algorithm: Algorithm }) {
  const { text, moves } = setUpOf(algorithm);

  return (
    <section>
      <h2 className={styles.title}>
        <Trans>Set it up</Trans>
      </h2>
      <p lang="en" className={styles.setUp}>
        {text}
      </p>
      {moves && <p className={styles.setUpMoves}>{spacedMoves(moves)}</p>}
    </section>
  );
}

/** The cases before and after this one in its list. */
function Neighbours({ algorithm, params }: { algorithm: Algorithm; params: URLSearchParams }) {
  const list = ALGORITHMS.filter(({ set }) => set === algorithm.set);
  const place = list.indexOf(algorithm);
  const [previous, next] = [list[place - 1], list[place + 1]];

  return (
    <nav aria-label={t`Other cases`} className={styles.neighbours}>
      {previous && (
        <TextLink to={casePath(previous, params)}>
          <Trans>Previous: {previous.name}</Trans>
        </TextLink>
      )}
      {next && (
        <TextLink to={casePath(next, params)} className={styles.next}>
          <Trans>Next: {next.name}</Trans>
        </TextLink>
      )}
    </nav>
  );
}
