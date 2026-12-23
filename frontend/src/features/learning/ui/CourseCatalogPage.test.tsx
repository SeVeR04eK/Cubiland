import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

describe('CourseCatalogPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows a course with its lessons in order', async () => {
    stubApi();
    renderLearning('/courses');

    expect(await screen.findByRole('heading', { level: 1, name: 'Courses' })).toBeInTheDocument();
    expect(await screen.findByText('3×3×3 · Beginner · 3 lessons')).toBeInTheDocument();
    const items = within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '01Notation, next lesson',
      '02White cross',
      '03First-layer corners',
    ]);
    expect(screen.queryByText(/lessons done/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(screen.getByRole('link', { name: 'View course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
  });

  it('shows how far the user is, and resumes at the next lesson', async () => {
    stubApi({}, { completed: ['notation'] });
    renderLearning('/courses');

    expect(await screen.findByText('1 of 3 lessons done · Next: White cross')).toBeInTheDocument();
    const items = within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '01Notation, done',
      '02White cross, next lesson',
      '03First-layer corners',
    ]);
    expect(screen.getByRole('link', { name: 'Resume course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
  });

  it('has nothing to resume when every lesson is completed', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses');

    expect(await screen.findByText('3 of 3 lessons done')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View course' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Resume|Start/ })).not.toBeInTheDocument();
  });

  it('asks a visitor to sign in, and remembers the lesson they wanted', async () => {
    setAuthState('anonymous');
    const { requests } = stubApi();
    const router = renderLearning('/courses');

    await userEvent.click(await screen.findByRole('link', { name: 'Sign in to start' }));

    expect(requests).not.toContain('GET /courses/course-1/progress');
    expect(screen.queryByRole('link', { name: 'Start course' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: '/courses/course-1/lessons/notation' });
  });

  it.each(['sections', 'progress'])(
    'still offers the course without its %s, and loads them again',
    async (missing) => {
      const path = `/courses/course-1/${missing}`;
      const { answers } = stubApi({ [path]: { status: 500 } });
      renderLearning('/courses');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Some course details could not be loaded.',
      );
      expect(screen.getByRole('link', { name: 'View course' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Start course' })).not.toBeInTheDocument();

      // The course stays in place while the rest is loaded again.
      answers[path] = 'pending';
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByRole('button', { name: 'Loading…' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View course' })).toBeInTheDocument();
    },
  );

  it('completes the cards once the progress could be loaded', async () => {
    const { answers } = stubApi(
      { '/courses/course-1/progress': { status: 500 } },
      { completed: ['notation'] },
    );
    renderLearning('/courses');

    const retry = await screen.findByRole('button', { name: 'Retry' });
    delete answers['/courses/course-1/progress'];
    await userEvent.click(retry);

    expect(await screen.findByRole('link', { name: 'Resume course' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the loading state', () => {
    stubApi({ '/courses': 'pending' });
    renderLearning('/courses');

    expect(screen.getByRole('status')).toHaveTextContent('Loading courses…');
  });

  it('says when there are no courses', async () => {
    stubApi({ '/courses': { status: 200, body: { items: [] } } });
    renderLearning('/courses');

    expect(await screen.findByText('No courses are available right now.')).toBeInTheDocument();
  });

  it('can be retried after a failure', async () => {
    const { answers } = stubApi({ '/courses': 'network-error' });
    renderLearning('/courses');

    expect(await screen.findByRole('alert')).toHaveTextContent('Courses could not be loaded.');
    answers['/courses'] = { status: 200, body: { items: [] } };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('No courses are available right now.')).toBeInTheDocument();
  });
});
