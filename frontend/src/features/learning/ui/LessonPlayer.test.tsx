import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { SOLVED_CUBE } from '@/shared/lib/cubeState';

import { lessonMoves } from '../lib/moves';
import { LessonPlayer } from './LessonPlayer';

const moves = (notation: string) =>
  lessonMoves([{ type: 'moves', notation, description: 'Take it out.' }], SOLVED_CUBE);

describe('LessonPlayer', () => {
  it('selects a move from the strip, and the ones beside it', async () => {
    render(<LessonPlayer moves={moves("R U R' U'")} />);
    expect(screen.getByRole('button', { name: 'Move 1: R' })).toHaveAttribute(
      'aria-current',
      'step',
    );

    await userEvent.click(screen.getByRole('button', { name: "Move 3: R'" }));
    expect(screen.getByRole('img', { name: "Move 3: R'" })).toBeInTheDocument();
    expect(
      screen.getByText('Right face. Its front edge moves down.').parentElement,
    ).toHaveAttribute('aria-hidden', 'false');

    await userEvent.click(screen.getByRole('button', { name: 'Next move' }));
    expect(screen.getByRole('img', { name: "Move 4: U'" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous move' }));
    expect(screen.getByRole('img', { name: "Move 3: R'" })).toBeInTheDocument();
  });

  it('can be paused while it plays', async () => {
    render(<LessonPlayer moves={moves("R U R' U'")} />);

    await userEvent.click(screen.getByRole('button', { name: 'Play all four' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));

    expect(screen.getByRole('button', { name: 'Play all four' })).toBeInTheDocument();
  });

  it('has no strip for a single move, and uses the words of the lesson', () => {
    render(<LessonPlayer moves={moves('F2')} />);

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Play the movePause',
    ]);
    expect(screen.getByText('Take it out.')).toBeInTheDocument();
  });
});
