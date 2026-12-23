import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

const PATH = '/courses/progress';

describe('LearningProgressPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the progress and the next step of each lesson', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning(PATH);

    const table = await screen.findByRole('table');
    const [, ...rows] = within(table).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      '01NotationCompleteView course',
      '02White crossIn progressResume',
      '03First-layer cornersNot startedView availability',
    ]);
    expect(within(table).getByRole('link', { name: 'View course: Notation' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    expect(within(table).getByRole('link', { name: 'Resume: White cross' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
    expect(screen.getByRole('link', { name: 'Resume lesson' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
    expect(screen.getByRole('link', { name: 'Course overview' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    await userEvent.click(
      within(table).getByRole('link', { name: 'View availability: First-layer corners' }),
    );

    expect(await screen.findByText(/complete “White cross” first/)).toBeInTheDocument();
  });

  it('offers to start the next lesson when it has not been opened', async () => {
    stubApi({}, { completed: ['notation'] });
    renderLearning(PATH);

    expect(await screen.findByRole('link', { name: 'Start: White cross' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume course' })).toBeInTheDocument();
  });

  it('has nothing to resume when every lesson is completed', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning(PATH);

    expect(await screen.findAllByText('Complete')).toHaveLength(3);
    expect(screen.queryByRole('link', { name: /Resume/ })).not.toBeInTheDocument();
  });

  it('leads to the courses when nothing has been started', async () => {
    stubApi();
    renderLearning(PATH);

    expect(
      await screen.findByText('No learning progress yet. Explore the beginner course.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse courses' })).toHaveAttribute(
      'href',
      '/courses',
    );
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi(
      { '/courses/course-1/progress': 'network-error' },
      { completed: ['notation'] },
    );
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your progress…');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your progress could not be loaded.',
    );
    delete answers['/courses/course-1/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
