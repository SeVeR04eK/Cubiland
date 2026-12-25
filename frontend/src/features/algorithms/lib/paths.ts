import { type Algorithm, type AlgorithmSet, algorithmWithId } from './algorithms';

export const LIST_PATHS: Record<AlgorithmSet, string> = {
  PLL: '/algorithms',
  OLL: '/algorithms/oll',
};

const withSearch = (path: string, params: URLSearchParams) =>
  params.size > 0 ? `${path}?${params}` : path;

/** The page of a case. It keeps the search of the list for the way back. */
export function casePath({ id }: Algorithm, query = ''): string {
  return withSearch(`/algorithms/${id}`, new URLSearchParams(query && { q: query }));
}

/** The drill that repeats the moves of a case. */
export const drillPath = ({ id }: Algorithm) => `/practice/one-algorithm?case=${id}`;

/** The list that a case stands in. */
export function listOf(caseId: string | undefined): AlgorithmSet {
  return algorithmWithId(caseId)?.set ?? 'PLL';
}

/** Back from a case to its list, with the search that was there. A case of OLL is chosen again. */
export function listPath(caseId: string | undefined, search = ''): string {
  const set = listOf(caseId);
  const query = new URLSearchParams(search).get('q');
  const params = new URLSearchParams(query ? { q: query } : undefined);
  if (set === 'OLL' && caseId) params.set('case', caseId);
  return withSearch(LIST_PATHS[set], params);
}
