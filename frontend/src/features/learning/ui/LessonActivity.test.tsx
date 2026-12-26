import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

const PATH = '/account';

/** The title, what happened and when, of each entry. */
async function events() {
  const items = await screen.findAllByRole('listitem');
  return items.map((item) => [
    within(item).getByRole('link').textContent,
    item.querySelector('p')?.textContent,
    item.querySelector('time')?.textContent,
  ]);
}

describe('LessonActivity', () => {
  beforeEach(() => {
    setAuthState('authenticated');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T11:00:00') });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lists the started and completed lessons, the latest first', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning(PATH);

    expect(await events()).toEqual([
      ['White cross', 'Lesson 2 started', 'Today, 10:00'],
      ['Notation', 'Lesson 1 finished', '21 December, 12:00'],
      ['Notation', 'Lesson 1 started', '21 December, 10:00'],
    ]);
    expect(screen.getByRole('link', { name: 'White cross' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
  });

  it('puts the completion on top when a lesson was started at the same moment', async () => {
    const at = '2026-12-23T12:00:00';
    stubApi({
      '/learning/progress': {
        status: 200,
        body: {
          items: [
            {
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
          ],
        },
      },
    });
    renderLearning(PATH);

    expect((await events()).map(([, activity]) => activity)).toEqual([
      'Lesson 1 finished',
      'Lesson 1 started',
    ]);
  });

  it('leads to the lessons when none has been started', async () => {
    stubApi();
    renderLearning(PATH);

    expect(await screen.findByText(/The lessons you start and finish/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the lessons' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi(
      { '/learning/progress': 'network-error' },
      { completed: ['notation'] },
    );
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your activity');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your activity did not load.');
    delete answers['/learning/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(await events()).toHaveLength(2);
  });
});
