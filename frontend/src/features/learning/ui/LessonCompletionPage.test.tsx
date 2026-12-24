import { onlineManager } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

const PATH = '/courses/course-1/lessons/cross/complete';

describe('LessonCompletionPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it('confirms the lesson and leads to the next one', async () => {
    stubApi({}, { completed: ['notation', 'cross'] });
    renderLearning(PATH);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lesson 2 is done' }),
    ).toBeVisible();
    expect(screen.getByText('Lesson 3 is open now: First-layer corners.')).toBeVisible();
    const map = screen.getByRole('list', { name: 'Lessons of the course' });
    expect(
      within(map)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['1Notation, done', '2White cross, done', '3First-layer corners, next']);
    expect(screen.getByRole('link', { name: 'Start lesson 3' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
    expect(screen.getByRole('link', { name: 'Back to the course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
  });

  it('says when that was the last lesson', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses/course-1/lessons/corners/complete');

    expect(
      await screen.findByText('You have finished all three lessons of the course.'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Time a solve' })).toHaveAttribute('href', '/timer');
    expect(screen.queryByRole('link', { name: /Start|Continue/ })).not.toBeInTheDocument();
  });

  it.each([
    ['is not completed', PATH],
    ['is not part of the course', '/courses/course-1/lessons/other/complete'],
    ['belongs to a missing course', '/courses/other/lessons/cross/complete'],
  ])('completes nothing when it is opened for a lesson that %s', async (_, path) => {
    const { requests } = stubApi({}, { completed: ['notation'] });
    renderLearning(path);

    expect(
      await screen.findByRole('heading', { name: 'This lesson is not finished' }),
    ).toBeVisible();
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('does not deny a completion when the connection is lost right after it', async () => {
    const { progress } = stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning('/courses/course-1/lessons/cross');

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    onlineManager.setOnline(false);
    await userEvent.click(complete);

    expect(await screen.findByRole('heading', { name: 'Your lessons did not load' })).toBeVisible();
    expect(progress.completed).toContain('cross');
    act(() => onlineManager.setOnline(true));

    expect(await screen.findByRole('heading', { name: 'Lesson 2 is done' })).toBeVisible();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi(
      { '/courses/course-1/progress': 'network-error' },
      { completed: ['notation', 'cross'] },
    );
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your lessons');
    const again = await screen.findByRole('button', { name: 'Load them again' });
    delete answers['/courses/course-1/progress'];
    await userEvent.click(again);

    expect(await screen.findByRole('heading', { name: 'Lesson 2 is done' })).toBeVisible();
  });
});
