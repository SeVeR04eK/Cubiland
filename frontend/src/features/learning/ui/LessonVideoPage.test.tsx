import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderLearning, stubApi } from '../test/fixtures';

const LESSON = '/courses/course-1/lessons/cross';
const PATH = `${LESSON}/video`;
const VIDEO = '/lessons/cross/video';
/** The lesson at PATH is open once the one before it is completed. */
const UNLOCKED = { completed: ['notation'] };

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('LessonVideoPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('plays the lesson and counts it as started', async () => {
    const { requests } = stubApi({}, UNLOCKED);
    renderLearning(PATH);

    expect(await screen.findByRole('region', { name: 'Video: White cross' })).toBeInTheDocument();
    expect(await heading('White cross')).toBeInTheDocument();
    expect(document.title).toBe('White cross, video · Cubiland');
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read this lesson' })).toHaveAttribute('href', LESSON);
    await waitFor(() => expect(requests).toContain('PUT /lessons/cross/progress'));
  });

  it('can complete the lesson', async () => {
    stubApi({}, UNLOCKED);
    const router = renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`${LESSON}/complete`));
  });

  it('leads to Premium, and to the text of the lesson', async () => {
    const { requests } = stubApi({ [VIDEO]: { status: 403 } }, UNLOCKED);
    renderLearning(PATH);

    expect(await heading('Videos are in Premium')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See Premium' })).toHaveAttribute('href', '/premium');
    expect(screen.getByRole('link', { name: 'Read this lesson' })).toHaveAttribute('href', LESSON);
    // Nobody has seen anything of it yet.
    expect(requests).not.toContain('PUT /lessons/cross/progress');
  });

  it('says that a lesson has no video', async () => {
    stubApi({ [VIDEO]: { status: 404 } }, UNLOCKED);
    renderLearning(PATH);

    expect(await heading('This lesson has no video')).toBeInTheDocument();
  });

  it('loads the video again after a failure', async () => {
    const { answers } = stubApi({ [VIDEO]: 'network-error' }, UNLOCKED);
    renderLearning(PATH);
    expect(await heading('The video did not load')).toBeInTheDocument();

    delete answers[VIDEO];
    answers[VIDEO] = {
      status: 200,
      body: {
        lesson_id: 'cross',
        title: 'White cross',
        parts: [
          { title: 'Start', scenes: [{ type: 'moves', notation: 'F2', description: 'Do it.' }] },
        ],
      },
    };
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(await screen.findByRole('region', { name: 'Video: White cross' })).toBeInTheDocument();
  });

  it('keeps a locked lesson locked', async () => {
    const { requests } = stubApi();
    renderLearning(PATH);

    expect(await heading('Lesson 2 is still locked')).toBeInTheDocument();
    expect(requests).not.toContain(`GET ${VIDEO}`);
  });
});
