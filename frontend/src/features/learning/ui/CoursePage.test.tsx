import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { course, renderLearning, returnToTab, sections, stubApi } from '../test/fixtures';

const PATH = '/courses/course-1';

/** The row of a lesson, by its number. */
function row(number: number) {
  return screen.getAllByRole('listitem')[number - 1] as HTMLElement;
}

describe('CoursePage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('lists the lessons by section, numbered through the whole course', async () => {
    stubApi();
    renderLearning(PATH);

    expect(await screen.findByRole('heading', { level: 1, name: course.title })).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Before you start',
      'First layer',
    ]);
    expect(screen.getAllByRole('heading', { level: 3 }).map((item) => item.textContent)).toEqual([
      '1. Notation',
      '2. White cross',
      '3. First-layer corners',
    ]);
    expect(row(3)).toHaveTextContent('Place the four white corners.');
    expect(screen.getByRole('img', { name: '0 of 3 lessons done' })).toBeInTheDocument();
    expect(
      screen.getByText('Three lessons, three stickers. The white one is next.'),
    ).toBeInTheDocument();
  });

  it('shows the state of each lesson, and opens only those that are not locked', async () => {
    stubApi({}, { completed: ['notation'], opened: ['cross'] });
    renderLearning(PATH);

    const [action, inRow] = await screen.findAllByRole('link', { name: 'Continue lesson 2' });
    expect(action).toHaveAttribute('href', `${PATH}/lessons/cross`);
    expect(row(2)).toContainElement(inRow as HTMLElement);
    expect(within(row(1)).getByRole('link', { name: '1. Notation' })).toHaveAttribute(
      'href',
      `${PATH}/lessons/notation`,
    );
    expect(within(row(3)).queryByRole('link')).not.toBeInTheDocument();
    expect(
      screen.getByText('Three lessons, three stickers. One is done, and the white one is next.'),
    ).toBeInTheDocument();

    await userEvent.click(within(row(3)).getByRole('button', { name: '3. First-layer corners' }));
    expect(screen.getByRole('dialog', { name: 'Lesson 3 is still locked' })).toHaveTextContent(
      'It opens when you finish lesson 2, White cross.',
    );
  });

  it('still knows the chosen lesson after the lessons were loaded again', async () => {
    const { answers } = stubApi({}, { completed: ['notation'] });
    renderLearning(PATH);
    await userEvent.click(await screen.findByRole('button', { name: '3. First-layer corners' }));

    const [first, second] = sections;
    const [corners, ...others] = second!.lessons.toReversed();
    const renamed = [...others.toReversed(), { ...corners!, title: 'The four corners' }];
    answers[`${PATH}/sections`] = {
      status: 200,
      body: { items: [first, { ...second!, lessons: renamed }] },
    };
    returnToTab();

    expect(await screen.findByText('3. The four corners')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Lesson 3 is still locked' })).toBeVisible();
  });

  it('says "Start" while the next lesson has not been opened', async () => {
    stubApi({}, { completed: ['notation'] });
    renderLearning(PATH);

    expect(await screen.findAllByRole('link', { name: 'Start lesson 2' })).toHaveLength(2);
  });

  it('leads to the timer when every lesson is done', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning(PATH);

    expect(await screen.findByRole('link', { name: 'Time a solve' })).toHaveAttribute(
      'href',
      '/timer',
    );
    expect(
      screen.getByText('Three lessons, three stickers. All of them are done.'),
    ).toBeInTheDocument();
  });

  it('shows a visitor the lessons as locked, with ways to get an account', async () => {
    setAuthState('anonymous');
    const { requests } = stubApi();
    const router = renderLearning(PATH);

    expect(await screen.findByRole('heading', { name: 'Three lessons' })).toBeVisible();
    expect(screen.getAllByText('Locked')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'I already have one' })).toHaveAttribute(
      'href',
      '/login',
    );
    await userEvent.click(within(row(1)).getByRole('button', { name: '1. Notation' }));
    expect(screen.getByRole('dialog', { name: 'Lessons need an account' })).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'Create free account' }));

    expect(router.state.location.state).toEqual({ from: `${PATH}/lessons/notation` });
    expect(requests).not.toContain('GET /courses/course-1/progress');
  });

  it('shows the lessons without a text that could not be loaded', async () => {
    stubApi({ '/lessons/cross': { status: 500 } });
    renderLearning(PATH);

    expect(await screen.findByRole('button', { name: '2. White cross' })).toBeInTheDocument();
    expect(row(1)).toHaveTextContent('Read a sequence of moves.');
  });

  it.each([
    [404, 'missing'],
    [422, 'malformed'],
  ])('answers a %i for a %s course with a way back', async (status) => {
    stubApi({ '/courses/course-1': { status } });
    renderLearning(PATH);

    expect(await screen.findByRole('heading', { name: 'This course is not here' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Learn' })).toHaveAttribute('href', '/courses');
  });

  it('says when the course has no lessons', async () => {
    stubApi({ '/courses/course-1/sections': { status: 200, body: { items: [] } } });
    renderLearning(PATH);

    expect(await screen.findByText('This course has no lessons at the moment.')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
  });

  it('says that it is loading, and loads again what failed', async () => {
    const { answers, requests } = stubApi({ '/courses/course-1/sections': { status: 500 } });
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading the course');
    const again = await screen.findByRole('button', { name: 'Load it again' });
    answers['/courses/course-1/sections'] = { status: 200, body: { items: sections } };
    await userEvent.click(again);

    expect(await screen.findAllByRole('link', { name: 'Start lesson 1' })).toHaveLength(2);
    // The course itself had loaded and is not asked for again.
    expect(requests.filter((request) => request === 'GET /courses/course-1')).toHaveLength(1);
  });

  it('does not guess which lessons are open when the progress cannot be loaded', async () => {
    const { answers } = stubApi({ '/courses/course-1/progress': { status: 500 } });
    renderLearning(PATH);

    const again = await screen.findByRole('button', { name: 'Load it again' });
    expect(screen.queryByText('1. Notation')).not.toBeInTheDocument();
    delete answers['/courses/course-1/progress'];
    await userEvent.click(again);

    expect(await screen.findAllByRole('link', { name: 'Start lesson 1' })).toHaveLength(2);
  });
});
