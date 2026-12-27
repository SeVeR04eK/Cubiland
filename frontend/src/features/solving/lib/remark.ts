import { withinSentence } from '@/shared/i18n';
import { ph, plural, t } from '@lingui/core/macro';

import { FAMOUS_SOLVES } from '@/shared/lib/famousSolves';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';

import type { Goal } from '../api/types';
import { type Average, DNF, formatAverage, type Metric, type SessionMetric } from './averages';
import { type Decimals, formatTime } from './formatTime';
import { goalTitle } from './goals';

/** What the timer says about a solve that has just ended. */
export interface Remark {
  text: string;
  /** What it took to get there, such as the old best. */
  detail?: string;
  /** record: the fastest solve ever. news: a best or first average. plain: nothing new. */
  kind: 'record' | 'news' | 'plain';
}

/** How the user stood at one moment. What is unknown is left out. */
export interface Standing {
  /** The user's fastest time in any session; null before the first one. */
  personalBest?: number | null;
  /** The averages of the session. */
  metrics?: readonly SessionMetric[];
  /** The solves of the session. */
  total?: number;
  /** The goals that were not reached yet. */
  goals?: readonly Goal[];
  /** The solves of today in every session, also those that are not saved yet. */
  solvesToday?: number;
}

/** Times that are worth a word when they are beaten for the first time, in seconds. */
const MILESTONES = [600, 300, 240, 180, 120, 60, 50, 40, 30, 25, 20, 15, 12, 10, 9, 8, 7, 6, 5];

const FIRST_AVERAGE = 5;

/** The averages from the one that matters most in a competition. */
const NAMES: [Metric, string][] = [
  ['AO5', t`average of 5`],
  ['AO12', t`average of 12`],
  ['AO25', t`average of 25`],
  ['AO50', t`average of 50`],
  ['AO100', t`average of 100`],
  ['MO3', t`mean of 3`],
];

function milestoneBetween(time: number, best: number): string | undefined {
  const seconds = MILESTONES.findLast((limit) => time < limit * 1000 && best >= limit * 1000);
  if (!seconds) return undefined;
  if (seconds === 60) return t`a minute`;
  return seconds > 60
    ? plural(seconds / 60, { one: '# minute', other: '# minutes' })
    : plural(seconds, { one: '# second', other: '# seconds' });
}

/** The goals that the user has reached with a solve. */
function reachedGoals(time: number, before: Standing, now: Standing): Goal[] {
  return (before.goals ?? []).filter(({ kind, target }) => {
    if (kind === 'SOLVES_A_DAY') return before.solvesToday === target - 1;
    const ofKind = ({ metric }: { metric: string }) => metric === kind;
    const result = kind === 'SINGLE' ? time : now.metrics?.find(ofKind)?.current;
    // A solve may have reached it just before, which the statistics do not know until it is saved.
    const earlier = before.metrics?.find(ofKind)?.best ?? DNF;
    return result != null && result < target && earlier >= target;
  });
}

/**
 * What there is to say about a solve, compared with how the user stood before it.
 * A goal comes first, because the user has set it.
 */
export function remarkOn(
  time: number,
  before: Standing,
  now: Standing,
  decimals: Decimals,
  scramble: string | null,
): Remark | undefined {
  const news = newsOf(time, before, now, decimals);
  const goals = reachedGoals(time, before, now).map((goal) => withinSentence(goalTitle(goal)));
  if (goals.length === 0) {
    const famous = FAMOUS_SOLVES.find((solve) => solve.scramble === scramble);
    if (!famous) return news;
    const text = t`${famous.solver} needed ${famous.time} seconds for this scramble.`;
    if (!news || news.kind === 'plain') return { kind: 'news', text };
    return { ...news, detail: news.detail ?? text };
  }
  const kind = news?.kind === 'record' ? 'record' : 'news';
  if (goals.length > 1) {
    return {
      kind,
      text: t`You reached ${ph({ number: numberWord(goals.length) })} of your goals.`,
      detail: capitalized(`${goals.join(', ')}.`),
    };
  }
  return {
    kind,
    text: t`You reached your goal: ${ph({ goal: goals[0]! })}.`,
    detail: news?.kind === 'plain' ? undefined : news?.text,
  };
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What is new about it, whatever the user wants to reach. */
function newsOf(
  time: number,
  before: Standing,
  now: Standing,
  decimals: Decimals,
): Remark | undefined {
  if (before.personalBest != null && time < before.personalBest) {
    const milestone = milestoneBetween(time, before.personalBest);
    const oldBest = formatTime(before.personalBest, decimals);
    return {
      kind: 'record',
      text: milestone ? t`Your first solve under ${milestone}.` : t`Your new personal best.`,
      // The two can differ by less than the digits that are shown.
      detail: oldBest === formatTime(time, decimals) ? undefined : t`The old best was ${oldBest}.`,
    };
  }

  const valueOf = (standing: Standing, name: Metric, key: 'current' | 'best'): Average =>
    standing.metrics?.find(({ metric }) => metric === name)?.[key];
  const averages = NAMES.map(([metric, name]) => ({
    name,
    value: valueOf(now, metric, 'current'),
    best: valueOf(before, metric, 'best'),
  })).filter((item): item is typeof item & { value: number } => {
    return item.value != null && item.value !== DNF;
  });
  // The longest one took the most solves.
  const first = averages.findLast(({ best }) => best === null);
  const beaten = averages.find(({ value, best }) => best != null && value < best);
  const news = first ?? beaten;
  if (news) {
    const time = formatAverage(news.value, decimals);
    const text = first ? t`First ${news.name}: ${time}.` : t`New best ${news.name}: ${time}.`;
    return { kind: 'news', text };
  }

  const average = valueOf(now, 'AO5', 'current');
  if (average != null) {
    const text = t`Your average of 5 is now ${ph({ time: formatAverage(average, decimals) })}.`;
    return { kind: 'plain', text };
  }
  if (now.total !== undefined && now.total > 0 && now.total < FIRST_AVERAGE) {
    const missing = FIRST_AVERAGE - now.total;
    const text = plural(missing, {
      one: `${numberWordCapital(missing)} more solve for your first average of 5.`,
      other: `${numberWordCapital(missing)} more solves for your first average of 5.`,
    });
    return { kind: 'plain', text };
  }
  return undefined;
}
