import { Globe } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';

import { BEGINNER_COURSE_ID, BEGINNER_LESSONS, LESSON_IDS, lessonPath } from '@/features/learning';
import { BigTime, type TimerLocationState } from '@/features/solving';
import { SolveTimesChart } from '@/features/statistics';
import { cubeStateFromMoves, SOLVED_CUBE, spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { dailyScramble } from '@/shared/lib/dailyScramble';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { useToday } from '@/shared/lib/useToday';
import { ButtonLink, Cube, CubeNet, Logo, TextLink } from '@/shared/ui';

import { sampleSolves } from '../lib/sampleAccount';
import { Algorithms } from './Algorithms';
import { Moves } from './Moves';
import styles from './StartPage.module.css';

/** What Cubiland is, for visitors. Nothing on it has to be loaded. */
export function StartPage() {
  usePageTitle();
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

const LATER = BEGINNER_LESSONS.filter(({ isOpen }) => !isOpen).length;
const OPEN_LESSONS = numberWordCapital(BEGINNER_LESSONS.length - LATER);

function Opening() {
  return (
    <section data-ground="mat" className={styles.opening}>
      <h1 className={styles.start}>
        Solve the cube. <br />
        Then get fast.
      </h1>
      <p className={styles.promise}>
        Learn it in free lessons, one step at a time. {OPEN_LESSONS} are open now, and the timer
        shows how fast you get.
      </p>
      <div className={styles.actions}>
        <ButtonLink to={lessonPath(BEGINNER_COURSE_ID, LESSON_IDS.notation)}>
          Start lesson 1
        </ButtonLink>
        <ButtonLink to="/timer" kind="secondary">
          Open the timer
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
        <h2 className={styles.title}>Nine lessons, one solved cube</h2>
        <p className={styles.text}>
          Each lesson solves one more part of the cube. {OPEN_LESSONS} are open now
          <span className={styles.largeOnly}>
            , up to the first layer. We are still writing the other {numberWord(LATER)}
          </span>
          .
        </p>
      </div>
      <TextLink to={`/courses/${BEGINNER_COURSE_ID}`} className={styles.wholeCourse}>
        See the course
      </TextLink>
      <ol className={styles.lessons}>
        {BEGINNER_LESSONS.map(({ title, cube, isOpen }) => (
          <li key={title} className={styles.lesson}>
            <span className={styles.lessonCube}>
              <Cube {...cube} ground="sheet" />
            </span>
            {title}
            {!isOpen && <span className={styles.later}>Later</span>}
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
          <h2 className={styles.title}>Green means let go</h2>
          <p className={styles.lead}>
            Hold the <span className={styles.largeOnly}>spacebar until the screen turns</span>
            <span className={styles.phoneOnly}>screen until it turns</span> green, then solve. Until
            you stop the clock, nothing else is on{' '}
            <span className={styles.largeOnly}>the screen</span>
            <span className={styles.phoneOnly}>it</span>.
          </p>
        </div>
        <ButtonLink to="/timer" className={styles.tryTimer}>
          Try the timer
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
        <h2 className={styles.title}>Watch your times fall</h2>
        <p className={styles.text}>
          Every dot is one solve, and each line is an average of the last 3 to 50. Untick a line to
          hide it. This learner became 17 seconds faster in two weeks.
        </p>
      </div>
      <p className={styles.sample}>Sample account, {solves.length} solves</p>
      <SolveTimesChart
        points={solves}
        best={best}
        mean={mean}
        decimals={2}
        height={isPhone ? 260 : 380}
        label="The solves of a sample account. Its average of 12 falls from 1:24 to 1:07."
        className={styles.chart}
      />
    </section>
  );
}

const PATTERNS = [
  { name: 'Checkerboard', moves: 'M2 E2 S2' },
  { name: 'Cube in a cube', moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U" },
  { name: 'Vertical stripes', moves: "F U F R L2 B D' R D2 L D' B R2 L F U F" },
  {
    name: 'Cube in a cube in a cube',
    moves: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'",
  },
];

function Patterns() {
  return (
    <section data-ground="sheet" className={cx(styles.sheet, styles.patternsSheet)}>
      <h2 className={styles.title}>Three moves make a checkerboard</h2>
      <p className={styles.text}>
        Take a solved cube and try <span className={styles.largeOnly}>the first one</span>
        <span className={styles.phoneOnly}>it</span>. Do it once more, and the cube is solved again.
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
    question: 'Do I need a special cube?',
    answer: 'No. Any 3×3×3 cube works, also an old one.',
  },
  {
    question: 'What does it cost?',
    answer: 'The beginner course, the timer and your solve history are free.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Not for the timer. Without an account your times are gone when you reload the page. ' +
      'Lessons need a free account, so they can remember where you are.',
  },
  {
    question: 'I can already solve it. What is here for me?',
    answer:
      'A timer with inspection, every average from Mo3 to Ao100, and charts of your times. ' +
      'The algorithms for all 57 OLL and 21 PLL cases are on this page.',
  },
];

function Questions() {
  return (
    <section data-ground="sheet" className={cx(styles.questions, styles.columns)}>
      <h2 className={cx(styles.title, styles.aside)}>Before you start</h2>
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
  const { moves, state } = useMemo(() => dailyScramble(new Date(today)), [today]);
  const timer: TimerLocationState = { scramble: moves };

  return (
    <section data-ground="mat" className={styles.today}>
      <div className={styles.todayText}>
        <h2 className={styles.todayTitle}>Today’s scramble</h2>
        <p className={styles.lead}>The same for everyone. How long do you need?</p>
        <p className={styles.scramble}>
          {moves.split(' ').map((move, index) => (
            <span key={index}>{move} </span>
          ))}
        </p>
      </div>
      <CubeNet state={state} className={styles.todayNet} />
      <ButtonLink to="/timer" state={timer} className={styles.todayAction}>
        Time it now
      </ButtonLink>
    </section>
  );
}

function Footer() {
  return (
    <footer data-ground="mat" className={styles.footer}>
      <Logo className={styles.footerLogo} />
      <nav aria-label="Foot of the page" className={styles.links}>
        <Link to={`/courses/${BEGINNER_COURSE_ID}`}>Course</Link>
        <Link to="/timer">Timer</Link>
        <Link to="/login">Sign in</Link>
      </nav>
      <p className={styles.language}>
        <Globe aria-hidden="true" size={18} />
        English
      </p>
    </footer>
  );
}
