import { useAddressState } from '@/shared/lib/useAddressState';

import type { Board } from '../api/leaderboardApi';
import { BOARDS } from '../lib/boards';

/** The board that the user looks at. It stands in the address. */
export function useBoard() {
  const [name, setName] = useAddressState('board');
  const current = BOARDS.find(({ board }) => board.toLowerCase() === name) ?? BOARDS[0]!;
  const choose = (board: Board) => setName(board === 'SINGLE' ? '' : board.toLowerCase());
  return [current, choose] as const;
}
