import { ArrowDown, ArrowUp } from 'lucide-react';

import { IconButton } from '@/shared/ui';

import type { Direction } from '../lib/lessonOrder';
import { moveButtonId } from '../lib/moveButtonId';

interface MoveButtonsProps {
  /** Of what is moved. */
  id: string;
  name: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (by: Direction) => void;
}

/** Two buttons in a row, which put something one place further. */
export function MoveButtons({ id, name, canMoveUp, canMoveDown, onMove }: MoveButtonsProps) {
  return (
    <>
      <IconButton
        id={moveButtonId(id, 'up')}
        variant="ghost"
        label={`Move ${name} up`}
        icon={<ArrowUp size={20} />}
        disabled={!canMoveUp}
        onClick={() => onMove('up')}
      />
      <IconButton
        id={moveButtonId(id, 'down')}
        variant="ghost"
        label={`Move ${name} down`}
        icon={<ArrowDown size={20} />}
        disabled={!canMoveDown}
        onClick={() => onMove('down')}
      />
    </>
  );
}
