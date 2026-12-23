import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

const PATH = '/account';

async function historyRows() {
  const table = await screen.findByRole('table', { name: 'Lesson history' });
  const [, ...rows] = within(table).getAllByRole<HTMLTableRowElement>('row');
  return rows.map((row) => Array.from(row.cells, (cell) => cell.textContent));
}

describe('LessonActivity', () => {
  beforeEach(() => {
    setAuthState('authenticated');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:00:00') });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lists the started and completed lessons, the latest first', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning(PATH);

    expect(await historyRows()).toEqual([
      ['02White crossBeginner 3×3×3', 'Started', '22 Dec · 10:00'],
      ['01NotationBeginner 3×3×3', 'Completed', '21 Dec · 12:00'],
      ['01NotationBeginner 3×3×3', 'Started', '21 Dec · 10:00'],
    ]);
    expect(screen.getByRole('link', { name: 'White cross' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
  });

  it('puts the completion on top when a lesson was started at the same moment', async () => {
    const at = '2026-12-23T12:00:00';
    stubApi({
      '/courses/course-1/progress': {
        status: 200,
        body: {
          course_id: 'course-1',
          lesson_count: 3,
          completed_lesson_count: 1,
          next_lesson_id: 'cross',
          lessons: [
            {
              lesson_id: 'notation',
              status: 'COMPLETED',
              started_at: at,
              completed_at: at,
              is_locked: false,
            },
          ],
        },
      },
    });
    renderLearning(PATH);

    expect((await historyRows()).map(([, activity]) => activity)).toEqual(['Completed', 'Started']);
  });

  it('says when no lesson has been started', async () => {
    stubApi();
    renderLearning(PATH);

    expect(await screen.findByText('You have not started a lesson yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi(
      { '/courses/course-1/progress': 'network-error' },
      { completed: ['notation'] },
    );
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your lesson history…');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your lesson history could not be loaded.',
    );
    delete answers['/courses/course-1/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await historyRows()).toHaveLength(2);
  });
});
