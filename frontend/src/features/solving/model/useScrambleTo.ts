import { skipToken, useQuery } from '@tanstack/react-query';

import { type CubeToScramble, scrambleTo } from '../lib/scrambleTo';
import type { Scrambles } from './useScrambles';

/** The scramble that leads to a given cube, in place of a random one. */
export function useScrambleTo(cube: CubeToScramble | null): Scrambles {
  const query = useQuery({
    queryKey: ['scramble', cube],
    queryFn: cube ? () => scrambleTo(cube) : skipToken,
    staleTime: Infinity,
    retry: false,
    // It is calculated here and needs no server.
    networkMode: 'always',
  });
  const hasFailed = query.isError && !query.isFetching;
  return {
    scramble: query.data
      ? { status: 'ready', moves: query.data }
      : { status: hasFailed ? 'error' : 'loading' },
    needsReload: query.errorUpdateCount > 1,
    canSkip: false,
    next: () => {
      if (hasFailed) void query.refetch();
    },
  };
}
