import { plural } from '@lingui/core/macro';

/** Every language has forms of its own for a number of things. */
const COUNTS = {
  case: (value: number) => plural(value, { one: '# case', other: '# cases' }),
  coin: (value: number) => plural(value, { one: '# coin', other: '# coins' }),
  lesson: (value: number) => plural(value, { one: '# lesson', other: '# lessons' }),
  move: (value: number) => plural(value, { one: '# move', other: '# moves' }),
  page: (value: number) => plural(value, { one: '# page', other: '# pages' }),
  request: (value: number) => plural(value, { one: '# request', other: '# requests' }),
  session: (value: number) => plural(value, { one: '# session', other: '# sessions' }),
  solve: (value: number) => plural(value, { one: '# solve', other: '# solves' }),
  star: (value: number) => plural(value, { one: '# star', other: '# stars' }),
  turn: (value: number) => plural(value, { one: '# turn', other: '# turns' }),
  visitor: (value: number) => plural(value, { one: '# visitor', other: '# visitors' }),
};

/**
 * A number of things that stands alone: "1 solve", "1,284 solves". Within a sentence,
 * write the whole sentence with `plural`, because some languages change it as a whole.
 */
export const countOf = (value: number, thing: keyof typeof COUNTS) => COUNTS[thing](value);
