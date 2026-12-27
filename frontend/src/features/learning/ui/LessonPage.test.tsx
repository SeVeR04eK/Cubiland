import { onlineManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { lesson, renderLearning, stubApi } from '../test/fixtures';

const PATH = '/courses/course-1/lessons/cross';
/** The lesson at PATH is open once the one before it is completed. */
const UNLOCKED = { completed: ['notation'] };

describe('LessonPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it('shows every kind of content as plain text', async () => {
    stubApi({}, UNLOCKED);
    renderLearning(PATH);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'White cross' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Lesson 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Make a daisy' })).toBeInTheDocument();
    expect(screen.getByText('Use <b>white</b> edges.')).toBeInTheDocument();
    expect(screen.getByText('Middle layer').closest('ol')).toBeInTheDocument();
    expect(screen.getAllByText('Front face, half turn.')).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'A daisy' })).toHaveAttribute(
      'src',
      '/lessons/beginner/daisy.svg',
    );
    expect(screen.getByText('The daisy')).toBeInTheDocument();
    expect(screen.getByText('Practice.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get a scramble' })).toHaveAttribute('href', '/timer');
  });

  it('shows the moves of the text on a cube', async () => {
    stubApi({}, UNLOCKED);
    renderLearning(PATH);

    const player = await screen.findByRole('region', { name: 'The moves on the cube' });
    expect(within(player).getByRole('img', { name: 'Move 1: F2' })).toBeInTheDocument();
    expect(within(player).getByRole('button', { name: 'Play the move' })).toBeInTheDocument();
  });

  it.each([
    ['without a note while everything is free', false, null],
    ['with a note while it is in Premium', true, 'in Premium'],
  ])('leads to the video %s', async (_, premium, note) => {
    stubApi(
      {
        '/features': { status: 200, body: { chat: false, premium } },
        '/premium/me': { status: 200, body: { subscription: null } },
      },
      UNLOCKED,
    );
    renderLearning(PATH);

    const link = await screen.findByRole('link', { name: 'Watch this lesson' });
    expect(link).toHaveAttribute('href', `${PATH}/video`);
    if (note) expect(await screen.findByText(note)).toBeInTheDocument();
    else expect(screen.queryByText('in Premium')).not.toBeInTheDocument();
  });

  it('has no video without moves', async () => {
    const blocks = [{ type: 'paragraph' as const, text: 'Look ahead.' }];
    const content = { ...lesson.content, blocks };
    stubApi({ '/lessons/cross': { status: 200, body: { ...lesson, content } } }, UNLOCKED);
    renderLearning(PATH);

    expect(await screen.findByText('Look ahead.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Watch this lesson' })).not.toBeInTheDocument();
  });

  it('leaves the letters of a single sequence to the cube', async () => {
    const blocks = [{ type: 'moves' as const, notation: "R U R'", description: 'Do them.' }];
    const content = { ...lesson.content, blocks };
    stubApi({ '/lessons/cross': { status: 200, body: { ...lesson, content } } }, UNLOCKED);
    renderLearning(PATH);

    expect(await screen.findByText('Do them.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Play R/ })).not.toBeInTheDocument();
  });

  it('plays the case that the reader chooses in the text', async () => {
    const blocks = ["R U R'", "L' U' L", 'F2'].map((notation) => ({
      type: 'moves' as const,
      notation,
      description: `Do ${notation}.`,
    }));
    const content = { ...lesson.content, blocks };
    stubApi({ '/lessons/cross': { status: 200, body: { ...lesson, content } } }, UNLOCKED);
    renderLearning(PATH);

    // The gaps between the moves are wider than a space.
    const second = await screen.findByRole('button', { name: /^Play L'\s+U'\s+L$/ });
    const strip = () =>
      screen.getAllByRole('button', { name: /^Move/ }).map((tile) => tile.ariaLabel);
    expect(strip()).toEqual(['Move 1: R', 'Move 2: U', "Move 3: R'"]);
    expect(screen.getByRole('button', { name: /^Play R/ })).toHaveAttribute('aria-current');

    await userEvent.click(second);
    expect(strip()).toEqual(["Move 1: L'", "Move 2: U'", 'Move 3: L']);
    expect(second).toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('shows the cube of the lesson when its text has no moves', async () => {
    const content = { ...lesson.content, blocks: lesson.content.blocks.slice(0, 2) };
    stubApi({ '/lessons/cross': { status: 200, body: { ...lesson, content } } }, UNLOCKED);
    renderLearning(PATH);

    expect(await screen.findByText('Build a white cross.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'The moves on the cube' })).not.toBeInTheDocument();
  });

  it('records that the lesson was opened, once', async () => {
    const { progress, requests } = stubApi({}, UNLOCKED);
    renderLearning(PATH);

    await waitFor(() => expect(progress.opened).toEqual(['cross']));
    // The answer is loaded again, and must not start another round.
    await waitFor(() =>
      expect(requests.filter((item) => item === 'GET /courses/course-1/progress')).toHaveLength(2),
    );
    expect(requests.filter((item) => item.startsWith('PUT'))).toEqual([
      'PUT /lessons/cross/progress',
    ]);
  });

  it('does not record a completed lesson as opened, and leads to the next one', async () => {
    const { requests } = stubApi({}, { completed: ['notation', 'cross'] });
    renderLearning(PATH);

    expect(await screen.findByRole('link', { name: 'Go to lesson 3' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
    expect(screen.queryByRole('button', { name: 'Complete lesson' })).not.toBeInTheDocument();
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('has no next lesson after the last one', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses/course-1/lessons/corners');

    expect(await screen.findByRole('link', { name: 'Go to the course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    expect(screen.queryByRole('link', { name: /Go to lesson/ })).not.toBeInTheDocument();
  });

  it('completes the lesson and leads to the next one', async () => {
    const { requests } = stubApi({}, UNLOCKED);
    const router = renderLearning(PATH);

    expect(await screen.findByText('Opens lesson 3, First-layer corners.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Complete lesson' }));

    expect(await screen.findByRole('heading', { name: 'Lesson 2 is done' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`${PATH}/complete`);
    expect(requests).toContain('POST /lessons/cross/complete');
    await userEvent.click(screen.getByRole('link', { name: 'Start lesson 3' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'First-layer corners' }),
    ).toBeInTheDocument();
    expect(screen.getByText('This is the last lesson of the course.')).toBeInTheDocument();
  });

  it('says that the completion is being saved', async () => {
    stubApi({ '/lessons/cross/complete': 'pending' }, UNLOCKED);
    renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));

    expect(screen.getByRole('button', { name: 'Saving' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('can be completed again after a failure, or read on', async () => {
    const { answers } = stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    const router = renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));
    expect(await screen.findByText('The lesson could not be saved')).toBeInTheDocument();
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    delete answers['/lessons/cross/complete'];
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Lesson 2 is done' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`${PATH}/complete`);
  });

  it('says so at once when there is no connection, instead of waiting for one', async () => {
    stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    onlineManager.setOnline(false);
    await userEvent.click(complete);

    expect(await screen.findByText('The lesson could not be saved')).toBeInTheDocument();
  });

  it('believes the server when only the answer to the completion was lost', async () => {
    const { progress } = stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    progress.completed = ['notation', 'cross'];
    await userEvent.click(complete);

    expect(await screen.findByRole('link', { name: 'Go to lesson 3' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('The lesson could not be saved')).not.toBeInTheDocument(),
    );
  });

  it('can still be read when its opening could not be saved', async () => {
    const { answers, progress } = stubApi({ '/lessons/cross/progress': { status: 500 } }, UNLOCKED);
    renderLearning(PATH);

    const message = 'Your start was not saved';
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    delete answers['/lessons/cross/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument());
    expect(progress.opened).toEqual(['cross']);
  });

  it('says which lesson to complete first instead of showing a locked one', async () => {
    const { requests } = stubApi();
    renderLearning('/courses/course-1/lessons/corners');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lesson 3 is still locked' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Build a white cross.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to lesson 1' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('leads to Premium when the lesson belongs to it', async () => {
    const { requests } = stubApi({ '/lessons/cross': { status: 403 } }, UNLOCKED);
    renderLearning(PATH);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This lesson is in Premium' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See Premium' })).toHaveAttribute('href', '/premium');
    expect(screen.getByRole('link', { name: 'Go to the course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('shows the lock when the lesson was locked after it had been opened', async () => {
    const { progress } = stubApi({}, { ...UNLOCKED, opened: ['cross'] });
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    progress.completed = [];
    await userEvent.click(complete);

    expect(
      await screen.findByText('It opens when you finish lesson 1, Notation.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('The lesson could not be saved')).not.toBeInTheDocument();
  });

  it('leaves out a block type it does not know', async () => {
    const blocks = [{ type: 'video', url: '/x' }, ...lesson.content.blocks];
    stubApi(
      {
        '/lessons/cross': {
          status: 200,
          body: { ...lesson, content: { ...lesson.content, blocks } },
        },
      },
      UNLOCKED,
    );
    renderLearning(PATH);

    expect(await screen.findByRole('heading', { name: 'Make a daisy' })).toBeInTheDocument();
  });

  it('does not show a lesson that is missing or belongs to another course', async () => {
    stubApi({ '/lessons/other': { status: 200, body: { ...lesson, id: 'other' } } });
    renderLearning('/courses/course-1/lessons/other');

    expect(
      await screen.findByRole('heading', { name: 'This lesson is not here' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the course' })).toBeInTheDocument();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi({ '/lessons/cross': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading the lesson');
    const again = await screen.findByRole('button', { name: 'Load it again' });
    answers['/lessons/cross'] = { status: 200, body: lesson };
    await userEvent.click(again);

    expect(await screen.findByText('Build a white cross.')).toBeInTheDocument();
  });
});
