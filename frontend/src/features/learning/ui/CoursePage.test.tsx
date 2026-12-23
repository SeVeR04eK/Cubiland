import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { course, renderLearning, sections, stubApi } from '../test/fixtures';

/** The lesson rows of every section, as text. */
function rows() {
  return screen.getAllByRole('listitem').map((item) => item.textContent);
}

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
    expect(rows()).toEqual([
      '01NotationNot started',
      '02White crossLocked',
      '03First-layer cornersLocked',
    ]);
    expect(screen.getByRole('link', { name: 'Start course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(screen.getByText('Beginner')).toBeInTheDocument();
  });

  it('shows the state of each lesson, and opens only those that are not locked', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning('/courses/course-1');

    expect(await screen.findByRole('link', { name: 'Resume lesson' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
    expect(rows()).toEqual([
      '01NotationComplete',
      '02White crossIn progress',
      '03First-layer cornersLocked',
    ]);
    expect(screen.getByRole('link', { name: /Notation/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /White cross/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /First-layer corners/ })).not.toBeInTheDocument();
  });

  it('calls it the course while the next lesson has not been opened', async () => {
    stubApi({}, { completed: ['notation'] });
    renderLearning('/courses/course-1');

    expect(await screen.findByRole('link', { name: 'Resume course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
  });

  it('has nothing to resume when every lesson is completed', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses/course-1');

    expect(await screen.findAllByText('Complete')).toHaveLength(3);
    expect(screen.queryByRole('link', { name: /Resume|Start/ })).not.toBeInTheDocument();
  });

  it('shows a visitor the lessons as locked, with ways to get an account', async () => {
    setAuthState('anonymous');
    const { requests } = stubApi();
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
    expect(requests).not.toContain('GET /courses/course-1/progress');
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
    const { answers, requests } = stubApi({ '/courses/course-1/sections': { status: 500 } });
    renderLearning('/courses/course-1');

    expect(screen.getByRole('status')).toHaveTextContent('Loading course lessons…');
    expect(await screen.findByRole('alert')).toHaveTextContent('This course could not be opened.');
    answers['/courses/course-1/sections'] = { status: 200, body: { items: sections } };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Start course' })).toBeInTheDocument();
    // The course itself had loaded and is not asked for again.
    expect(requests.filter((request) => request === 'GET /courses/course-1')).toHaveLength(1);
  });

  it('does not guess which lessons are open when the progress cannot be loaded', async () => {
    const { answers } = stubApi({ '/courses/course-1/progress': { status: 500 } });
    renderLearning('/courses/course-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('This course could not be opened.');
    delete answers['/courses/course-1/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Start course' })).toBeInTheDocument();
  });
});
