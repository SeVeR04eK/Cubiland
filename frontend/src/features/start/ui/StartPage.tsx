import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMemo } from 'react';
import { Link } from 'react-router';

import { BEGINNER_COURSE_ID, BEGINNER_LESSONS, LESSON_IDS, lessonPath } from '@/features/learning';
import { BigTime, type TimerLocationState } from '@/features/solving';
import { SolveTimesChart } from '@/features/statistics';
import { cubeStateFromMoves, SOLVED_CUBE, spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { dailyScramble } from '@/shared/lib/dailyScramble';
import { aboutFamousSolve } from '@/shared/lib/famousSolves';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { useToday } from '@/shared/lib/useToday';
import { ButtonLink, Cube, CubeNet, Logo, TextLink } from '@/shared/ui';

import { sampleSolves } from '../lib/sampleAccount';
import { Algorithms } from './Algorithms';
import { Languages } from './Languages';
import { Moves } from './Moves';
import styles from './StartPage.module.css';

/** What Cubiland is, for visitors. Nothing on it has to be loaded. */
export function StartPage() {
  usePageTitle(t`Learn to solve the cube`);
  return (
    <main>
      <Opening />
      <Course />
      <Moves />
      <Timer />
      <Progress />
      <Algorithms />
      <Patterns />
      <Questions />
      <TodaysScramble />
      <Footer />
    </main>
  );
}

function Opening() {
  return (
    <section data-ground="mat" className={styles.opening}>
      <h1 className={styles.start}>
        <Trans>
          Solve the cube. <br />
          Then get fast.
        </Trans>
      </h1>
      <p className={styles.promise}>
        <Trans>
          Nine free lessons take you from the first turn to a full solve. After that, the timer
          shows how fast you get.
        </Trans>
      </p>
      <div className={styles.actions}>
        <ButtonLink to={lessonPath(BEGINNER_COURSE_ID, LESSON_IDS.notation)}>
          <Trans>Start lesson 1</Trans>
        </ButtonLink>
        <ButtonLink to="/timer" kind="secondary">
          <Trans>Open the timer</Trans>
        </ButtonLink>
      </div>
      <Cube state={SOLVED_CUBE} move="U" progress={24 / 90} shadow className={styles.openingCube} />
    </section>
  );
}

function Course() {
  return (
    <section data-ground="sheet" className={cx(styles.sheet, styles.columns, styles.course)}>
      <div className={styles.aside}>
        <h2 className={styles.title}>
          <Trans>Nine lessons, one solved cube</Trans>
        </h2>
        <p className={styles.text}>
          <Trans>
            Each lesson solves one more part of the cube. Finish it and the next one opens.
            <span className={styles.largeOnly}>
              {' '}
              At the end you go from a scramble to a solved cube without looking anything up.
            </span>
          </Trans>
        </p>
      </div>
      <TextLink to={`/courses/${BEGINNER_COURSE_ID}`} className={styles.wholeCourse}>
        <Trans>See the whole course</Trans>
      </TextLink>
      <ol className={styles.lessons}>
        {BEGINNER_LESSONS.map(({ title, cube }) => (
          <li key={title} className={styles.lesson}>
            <span className={styles.lessonCube}>
              <Cube {...cube} ground="sheet" />
            </span>
            {title}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Timer() {
  return (
    <section data-ground="mat" className={styles.timer}>
      <div aria-hidden="true" className={styles.clock}>
        <BigTime text="0.00" />
      </div>
      <div className={styles.timerText}>
        <div>
          <h2 className={styles.title}>
            <Trans>Green means let go</Trans>
          </h2>
          <p className={styles.lead}>
            <Trans>
              Hold the <span className={styles.largeOnly}>spacebar until the screen turns</span>
              <span className={styles.phoneOnly}>screen until it turns</span> green, then solve.
              Until you stop the clock, nothing else is on{' '}
              <span className={styles.largeOnly}>the screen</span>
              <span className={styles.phoneOnly}>it</span>.
            </Trans>
          </p>
        </div>
        <ButtonLink to="/timer" className={styles.tryTimer}>
          <Trans>Try the timer</Trans>
        </ButtonLink>
      </div>
    </section>
  );
}

function Progress() {
  const isPhone = usePhoneLayout();
  const today = useToday();
  const solves = useMemo(() => sampleSolves(new Date(today)), [today]);
  const times = solves.flatMap(({ mean_ms }) => mean_ms ?? []);
  const best = Math.min(...times);
  const mean = Math.round(times.reduce((sum, time) => sum + time, 0) / times.length);

  return (
    <section data-ground="sheet" className={cx(styles.sheet, styles.progress)}>
      <div>
        <h2 className={styles.title}>
          <Trans>Watch your times fall</Trans>
        </h2>
        <p className={styles.text}>
          <Trans>
            Every dot is one solve, and each line is an average of the last 3 to 50. Untick a line
            to hide it. This learner became 17 seconds faster in two weeks.
          </Trans>
        </p>
      </div>
      <p className={styles.sample}>
        <Trans>Sample account, {ph({ count: solves.length })} solves</Trans>
      </p>
      <SolveTimesChart
        points={solves}
        best={best}
        mean={mean}
        decimals={2}
        height={isPhone ? 260 : 380}
        label={t`The solves of a sample account. Its average of 12 falls from 1:24 to 1:07.`}
        className={styles.chart}
      />
    </section>
  );
}

const PATTERNS = [
  { name: t`Checkerboard`, moves: 'M2 E2 S2' },
  { name: t`Cube in a cube`, moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U" },
  { name: t`Vertical stripes`, moves: "F U F R L2 B D' R D2 L D' B R2 L F U F" },
  {
    name: t`Cube in a cube in a cube`,
    moves: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'",
  },
];

function Patterns() {
  return (
    <section data-ground="sheet" className={cx(styles.sheet, styles.patternsSheet)}>
      <h2 className={styles.title}>
        <Trans>Three moves make a checkerboard</Trans>
      </h2>
      <p className={styles.text}>
        <Trans>
          Take a solved cube and try <span className={styles.largeOnly}>the first one</span>
          <span className={styles.phoneOnly}>it</span>. Each achievement{' '}
          <span className={styles.largeOnly}>in Cubiland </span>teaches your cube another pattern.
        </Trans>
      </p>
      <ul className={styles.patterns}>
        {PATTERNS.map(({ name, moves }) => (
          <li key={name} className={styles.pattern}>
            <Cube state={cubeStateFromMoves(moves)} ground="sheet" />
            <div className={styles.patternText}>
              <h3 className={styles.rowTitle}>{name}</h3>
              <p>{spacedMoves(moves)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const QUESTIONS = [
  {
    question: t`Do I need a special cube?`,
    answer: t`No. Any 3×3×3 cube works, also an old one.`,
  },
  {
    question: t`What does it cost?`,
    answer: t`The beginner course, the timer and your solve history are free.`,
  },
  {
    question: t`Do I need an account?`,
    answer:
      t`Not for the timer. Without an account your times are gone when you reload the page. ` +
      t`Lessons need a free account, so they can remember where you are.`,
  },
  {
    question: t`I can already solve it. What is here for me?`,
    answer:
      t`A timer with inspection and averages, all 57 OLL and 21 PLL cases, and drills that ask ` +
      t`you to name them.`,
  },
];

function Questions() {
  return (
    <section data-ground="sheet" className={cx(styles.questions, styles.columns)}>
      <h2 className={cx(styles.title, styles.aside)}>
        <Trans>Before you start</Trans>
      </h2>
      <dl className={styles.answers}>
        {QUESTIONS.map(({ question, answer }) => (
          <div key={question}>
            <dt className={styles.rowTitle}>{question}</dt>
            <dd className={styles.answer}>{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TodaysScramble() {
  const today = useToday();
  const { moves, state, solve } = useMemo(() => dailyScramble(new Date(today)), [today]);
  const timer: TimerLocationState = { scramble: moves };

  return (
    <section data-ground="mat" className={styles.today}>
      <div className={styles.todayText}>
        <h2 className={styles.todayTitle}>
          <Trans>Today’s scramble</Trans>
        </h2>
        <p className={styles.lead}>
          {aboutFamousSolve(solve)} <Trans>How long do you need?</Trans>
        </p>
        <p className={styles.scramble}>
          {moves.split(' ').map((move, index) => (
            <span key={index}>{move} </span>
          ))}
        </p>
      </div>
      <CubeNet state={state} className={styles.todayNet} />
      <ButtonLink to="/timer" state={timer} className={styles.todayAction}>
        <Trans>Time it now</Trans>
      </ButtonLink>
    </section>
  );
}

function Footer() {
  return (
    <footer data-ground="mat" className={styles.footer}>
      <Logo className={styles.footerLogo} />
      <nav aria-label={t`Foot of the page`} className={styles.links}>
        <Link to={`/courses/${BEGINNER_COURSE_ID}`}>
          <Trans>Course</Trans>
        </Link>
        <Link to="/timer">
          <Trans>Timer</Trans>
        </Link>
        <Link to="/community">
          <Trans>Community</Trans>
        </Link>
        <Link to="/privacy">
          <Trans>Privacy</Trans>
        </Link>
        <Link to="/login">
          <Trans>Sign in</Trans>
        </Link>
      </nav>
      <Languages />
    </footer>
  );
}
