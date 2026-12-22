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
      '01Notation',
      '02White cross',
      '03First-layer corners',
    ]);
    expect(screen.getByRole('link', { name: 'Start course' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(screen.getByRole('link', { name: 'View course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
  });

  it('asks a visitor to sign in, and remembers the lesson they wanted', async () => {
    setAuthState('anonymous');
    stubApi();
    const router = renderLearning('/courses');

    await userEvent.click(await screen.findByRole('link', { name: 'Sign in to start' }));

    expect(screen.queryByRole('link', { name: 'Start course' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: '/courses/course-1/lessons/notation' });
  });

  it('still offers the course when its lessons cannot be loaded', async () => {
    stubApi({ '/courses/course-1/sections': { status: 500 } });
    renderLearning('/courses');

    expect(await screen.findByRole('link', { name: 'View course' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start course' })).not.toBeInTheDocument();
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
