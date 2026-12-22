import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { course, renderLearning, sections, stubApi } from '../test/fixtures';

describe('CoursePage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('lists the lessons by section, numbered through the whole course', async () => {
    stubApi();
    renderLearning('/courses/course-1');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Beginner 3×3×3' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'First layer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /03\s*First-layer corners/ })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
    expect(screen.getByRole('link', { name: 'Start course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(screen.getByText('Beginner')).toBeInTheDocument();
  });

  it('shows a visitor the lessons as locked, with ways to get an account', async () => {
    setAuthState('anonymous');
    stubApi();
    renderLearning('/courses/course-1');

    expect(
      await screen.findByText('Create an account or sign in to start this course.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Locked')).toHaveLength(3);
    expect(screen.queryByRole('link', { name: /White cross/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start course' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it.each([
    [404, 'missing'],
    [422, 'malformed'],
  ])('answers a %i for a %s course with a way back', async (status) => {
    stubApi({ '/courses/course-1': { status } });
    renderLearning('/courses/course-1');

    expect(await screen.findByText('This course is not available.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to courses' })).toHaveAttribute(
      'href',
      '/courses',
    );
  });

  it('says when the course has no lessons', async () => {
    stubApi({ '/courses/course-1/sections': { status: 200, body: { items: [] } } });
    renderLearning('/courses/course-1');

    expect(
      await screen.findByText('No lessons are available in this course right now.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: course.title })).toBeInTheDocument();
  });

  it('shows the loading state, and retries what failed', async () => {
    const { answers, fetchMock } = stubApi({ '/courses/course-1/sections': { status: 500 } });
    renderLearning('/courses/course-1');

    expect(screen.getByRole('status')).toHaveTextContent('Loading course lessons…');
    expect(await screen.findByRole('alert')).toHaveTextContent('This course could not be opened.');
    answers['/courses/course-1/sections'] = { status: 200, body: { items: sections } };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Start course' })).toBeInTheDocument();
    // The course itself had loaded and is not asked for again.
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
