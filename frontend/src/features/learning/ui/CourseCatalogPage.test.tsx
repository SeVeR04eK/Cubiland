import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { premiumAnswers, subscription } from '@/features/premium/test/fixtures';

import { outline, renderLearning, returnToTab, sections, stubApi } from '../test/fixtures';

/** The lessons of the course as the strip of cubes shows them. */
async function lessons() {
  const [strip] = await screen.findAllByRole('list');
  return within(strip as HTMLElement).getAllByRole('listitem');
}

describe('CourseCatalogPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the course with its lessons in order', async () => {
    stubApi();
    renderLearning('/courses');

    expect(await screen.findByRole('heading', { level: 1, name: outline.title })).toBeVisible();
    expect((await lessons()).map((item) => item.textContent)).toEqual([
      'Up next Notation',
      ' White cross',
      ' First-layer corners',
    ]);
    expect(screen.getByRole('link', { name: 'Start lesson 1' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(screen.getByRole('link', { name: 'See all three lessons' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
  });

  it('shows what is done, and continues with the next lesson', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning('/courses');

    expect(await screen.findByRole('link', { name: 'Continue lesson 2' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
    expect((await lessons()).map((item) => item.textContent)).toEqual([
      'Done Notation',
      'Up next White cross',
      ' First-layer corners',
    ]);
    expect(screen.getByRole('link', { name: 'Done Notation' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
  });

  it('says what opens a lesson that is still locked', async () => {
    stubApi();
    renderLearning('/courses');

    await userEvent.click(await screen.findByRole('button', { name: 'Locked White cross' }));
    const dialog = screen.getByRole('dialog', { name: 'Lesson 2 is still locked' });
    expect(dialog).toHaveTextContent('It opens when you finish lesson 1, Notation.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toHaveAttribute('open');

    await userEvent.click(screen.getByRole('button', { name: 'Locked First-layer corners' }));
    expect(dialog).toHaveAccessibleName('Lesson 3 is still locked');
    expect(dialog).toHaveTextContent(
      'Lessons open one after another. Lesson 1, Notation, is next.',
    );
    expect(within(dialog).getByRole('link', { name: 'Go to lesson 1' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
  });

  it('leads to the timer when every lesson is done', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses');

    expect(await screen.findByRole('link', { name: 'Time a solve' })).toHaveAttribute(
      'href',
      '/timer',
    );
    expect(screen.getAllByText('Done')).toHaveLength(3);
  });

  it('offers a visitor an account, and remembers the lesson they wanted', async () => {
    setAuthState('anonymous');
    const { requests } = stubApi();
    const router = renderLearning('/courses');

    await userEvent.click(await screen.findByRole('button', { name: 'Locked White cross' }));
    const dialog = screen.getByRole('dialog', { name: 'Lessons need an account' });
    expect(within(dialog).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    await userEvent.click(within(dialog).getByRole('link', { name: 'Create account' }));

    expect(requests).not.toContain('GET /learning/progress');
    expect(router.state.location.pathname).toBe('/register');
    expect(router.state.location.state).toEqual({ from: '/courses/course-1/lessons/notation' });
  });

  it('lets a visitor go on without an account', async () => {
    setAuthState('anonymous');
    stubApi();
    const router = renderLearning('/courses');
    await userEvent.click(await screen.findByRole('button', { name: 'Locked White cross' }));

    await userEvent.click(screen.getByRole('button', { name: 'Stay here' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/courses');
  });

  it('lists the other courses', async () => {
    const other = { ...outline, id: 'course-2', title: 'Full CFOP', lesson_count: 1, position: 2 };
    const { requests } = stubApi({
      '/courses': { status: 200, body: { items: [outline, other], pagination: { total: 2 } } },
    });
    renderLearning('/courses');

    expect(await screen.findByRole('heading', { name: 'More courses' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Full CFOP' })).toHaveAttribute(
      'href',
      '/courses/course-2',
    );
    expect(screen.getByText('1 lesson')).toBeVisible();
    // However many courses there are.
    expect(requests.toSorted()).toEqual([
      'GET /courses',
      'GET /features',
      'GET /learning/progress',
    ]);
  });

  describe('with a course that needs Premium', () => {
    const advanced = { ...outline, id: 'course-2', title: 'Full CFOP', needs_premium: true };
    const answers = (items: unknown[]) => ({
      ...premiumAnswers(null),
      '/courses': { status: 200, body: { items, pagination: { total: items.length } } },
    });

    it('marks it among the others, for those who have Premium as well', async () => {
      const api = stubApi(answers([outline, advanced]));
      renderLearning('/courses');

      expect(await screen.findByText('Premium, 3 lessons')).toBeVisible();
      expect(screen.getByText(/The course is free\./)).toBeVisible();

      Object.assign(api.answers, premiumAnswers(subscription));
      returnToTab();
      expect(await screen.findByText('Premium, 3 lessons')).toBeVisible();
    });

    it('leads to Premium in place of its lessons', async () => {
      stubApi(answers([{ ...outline, needs_premium: true }]), { completed: ['notation'] });
      renderLearning('/courses');

      expect(await screen.findByRole('link', { name: 'See Premium' })).toHaveAttribute(
        'href',
        '/premium',
      );
      expect(screen.getByText(/The course is part of Premium\./)).toBeVisible();
      expect(screen.queryByText('Up next')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Done Notation' }));
      expect(screen.getByRole('dialog', { name: 'This lesson is in Premium' })).toBeVisible();
    });

    it('opens it for those who have Premium', async () => {
      stubApi({
        ...answers([{ ...outline, needs_premium: true }]),
        ...premiumAnswers(subscription),
      });
      renderLearning('/courses');

      expect(await screen.findByRole('link', { name: 'Start lesson 1' })).toBeVisible();
      expect(screen.queryByRole('link', { name: 'See Premium' })).not.toBeInTheDocument();
    });

    it('says nothing about Premium while there is none', async () => {
      stubApi({ ...answers([outline, advanced]), '/features': { status: 503 } });
      renderLearning('/courses');

      expect(await screen.findByText('3 lessons')).toBeVisible();
      expect(screen.queryByText(/Premium/)).not.toBeInTheDocument();
    });
  });

  it('closes the dialog about a lesson when another course takes the place of its own', async () => {
    const lesson = { ...sections[0]!.lessons[0]!, id: 'first-pair', title: 'First pair' };
    const other = {
      ...outline,
      id: 'course-2',
      title: 'CFOP',
      lesson_count: 1,
      position: 2,
      sections: [{ ...sections[0]!, id: 'pairs', lessons: [lesson] }],
    };
    const { answers } = stubApi({
      '/courses': { status: 200, body: { items: [outline, other], pagination: { total: 2 } } },
    });
    renderLearning('/courses');
    await userEvent.click(await screen.findByRole('button', { name: 'Locked White cross' }));
    const dialog = screen.getByRole('dialog', { name: 'Lesson 2 is still locked' });

    // The user began the other course on another device.
    const begun = {
      lesson_id: 'first-pair',
      status: 'IN_PROGRESS',
      started_at: '2026-12-24T10:00:00',
      completed_at: null,
      is_locked: false,
    };
    answers['/learning/progress'] = {
      status: 200,
      body: { items: [{ course_id: 'course-2', lessons: [begun], next_lesson_id: 'first-pair' }] },
    };
    returnToTab();

    expect(await screen.findByRole('heading', { level: 1, name: 'CFOP' })).toBeVisible();
    expect(dialog).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('can load the progress again', async () => {
    const path = '/learning/progress';
    const { answers } = stubApi({ [path]: { status: 500 } }, { completed: ['notation'] });
    renderLearning('/courses');

    expect(await screen.findByRole('heading', { name: 'The courses did not load' })).toBeVisible();
    answers[path] = 'pending';
    await userEvent.click(screen.getByRole('button', { name: 'Load them again' }));
    expect(await screen.findByRole('button', { name: 'Loading' })).toBeInTheDocument();
  });

  it('shows the course once the rest could be loaded', async () => {
    const { answers } = stubApi(
      { '/learning/progress': { status: 500 } },
      { completed: ['notation'] },
    );
    renderLearning('/courses');

    const again = await screen.findByRole('button', { name: 'Load them again' });
    delete answers['/learning/progress'];
    await userEvent.click(again);

    expect(await screen.findByRole('link', { name: 'Start lesson 2' })).toBeVisible();
  });

  it('says that it is loading', () => {
    stubApi({ '/courses': 'pending' });
    renderLearning('/courses');

    expect(screen.getByRole('status')).toHaveTextContent('Loading the courses');
  });

  it('says when there are no courses, also after a failure', async () => {
    const { answers } = stubApi({ '/courses': 'network-error' });
    renderLearning('/courses');

    const again = await screen.findByRole('button', { name: 'Load them again' });
    answers['/courses'] = { status: 200, body: { items: [] } };
    await userEvent.click(again);

    expect(await screen.findByRole('heading', { name: 'There is no course yet' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open the timer' })).toHaveAttribute('href', '/timer');
  });
});
