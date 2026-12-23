import { onlineManager } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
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

  it('confirms the lesson and leads to the course and the next lesson', async () => {
    stubApi({}, { completed: ['notation', 'cross'] });
    renderLearning(PATH);

    expect(await screen.findByText('Lesson 02 · White cross')).toBeInTheDocument();
    expect(screen.getByText('Your learning progress has been saved.')).toBeInTheDocument();
    expect(screen.getByText('2 / 3 lessons')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    expect(screen.getByRole('link', { name: 'Continue learning' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
  });

  it('says when that was the last lesson', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses/course-1/lessons/corners/complete');

    expect(
      await screen.findByText('You have completed every lesson of this course.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continue learning' })).not.toBeInTheDocument();
  });

  it.each([
    ['is not completed', PATH],
    ['is not part of the course', '/courses/course-1/lessons/other/complete'],
    ['belongs to a missing course', '/courses/other/lessons/cross/complete'],
  ])('completes nothing when it is opened for a lesson that %s', async (_, path) => {
    const { requests } = stubApi({}, { completed: ['notation'] });
    renderLearning(path);

    expect(await screen.findByText('No lesson completion has been recorded.')).toBeInTheDocument();
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('does not deny a completion when the connection is lost right after it', async () => {
    const { progress } = stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning('/courses/course-1/lessons/cross');

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    onlineManager.setOnline(false);
    await userEvent.click(complete);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your progress could not be loaded.',
    );
    expect(progress.completed).toContain('cross');
    act(() => onlineManager.setOnline(true));

    expect(await screen.findByText('2 / 3 lessons')).toBeInTheDocument();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi(
      { '/courses/course-1/progress': 'network-error' },
      { completed: ['notation', 'cross'] },
    );
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your progress…');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your progress could not be loaded.',
    );
    delete answers['/courses/course-1/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('2 / 3 lessons')).toBeInTheDocument();
  });
});
