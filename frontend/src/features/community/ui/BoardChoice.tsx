import { t } from '@lingui/core/macro';

import { Filter } from '@/shared/ui';

import type { Board } from '../api/leaderboardApi';
import { BOARDS } from '../lib/boards';
import styles from './BoardChoice.module.css';

interface BoardChoiceProps {
  current: Board;
  onChoose: (board: Board) => void;
}

export function BoardChoice({ current, onChoose }: BoardChoiceProps) {
  return (
    <div role="group" aria-label={t`Ranked by`} className={styles.boards}>
      {BOARDS.map(({ board, label }) => (
        <Filter key={board} selected={board === current} onSelect={() => onChoose(board)}>
          {label}
        </Filter>
      ))}
    </div>
  );
}
