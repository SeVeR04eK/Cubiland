import { type Algorithm, type AlgorithmSet, algorithmWithId } from './algorithms';

export const LIST_PATHS: Record<AlgorithmSet, string> = {
  PLL: '/algorithms',
  OLL: '/algorithms/oll',
  F2L: '/algorithms/f2l',
};

const withSearch = (path: string, params: URLSearchParams) =>
  params.size > 0 ? `${path}?${params}` : path;

/** What a list shows: the search and the filter. */
function shownIn(params: URLSearchParams): URLSearchParams {
  return new URLSearchParams([...params].filter(([name]) => name === 'q' || name === 'show'));
}

/** The page of a case. It keeps what its list shows for the way back. */
export function casePath({ id }: Algorithm, params = new URLSearchParams()): string {
  return withSearch(`/algorithms/${id}`, shownIn(params));
}

/** The drill that repeats the moves of a case. */
export const drillPath = ({ id }: Algorithm) => `/practice/one-algorithm?case=${id}`;

/** The list that a case stands in. */
export function listOf(caseId: string | undefined): AlgorithmSet {
  return algorithmWithId(caseId)?.set ?? 'PLL';
}

/** Back from a case to its list as it was. A case that was chosen beside the pictures is chosen again. */
export function listPath(caseId: string | undefined, search = ''): string {
  const set = listOf(caseId);
  const params = shownIn(new URLSearchParams(search));
  if (set !== 'PLL' && caseId) params.set('case', caseId);
  return withSearch(LIST_PATHS[set], params);
}
