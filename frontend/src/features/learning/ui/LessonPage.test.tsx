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
    expect(screen.getByText('Beginner 3×3×3 · Lesson 02 of 03')).toBeInTheDocument();
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Make a daisy' })).toBeInTheDocument();
    expect(screen.getByText('Use <b>white</b> edges.')).toBeInTheDocument();
    expect(screen.getByText('Middle layer').closest('ol')).toBeInTheDocument();
    expect(screen.getByText('F2')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'A daisy' })).toHaveAttribute(
      'src',
      '/lessons/beginner/daisy.svg',
    );
    expect(screen.getByText('The daisy')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Practice' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practise with timer' })).toHaveAttribute(
      'href',
      '/timer',
    );
  });

  it('shows the progress in the course beside the lesson', async () => {
    stubApi({}, UNLOCKED);
    renderLearning(PATH);

    const outline = await screen.findByRole('navigation', { name: 'Course lessons' });
    expect(screen.getByText('1 of 3 complete')).toBeInTheDocument();
    const items = within(outline).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '01NotationDone',
      '02White crossNow',
      '03First-layer corners',
    ]);
    expect(within(outline).getByRole('link', { name: /White cross/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(outline).getAllByRole('link')).toHaveLength(2);
    expect(
      within(items[2] as HTMLElement).getByRole('img', { name: 'Locked' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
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

    expect(await screen.findByRole('link', { name: 'Next lesson' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
    expect(screen.queryByRole('button', { name: 'Complete lesson' })).not.toBeInTheDocument();
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('has no next lesson after the last one', async () => {
    stubApi({}, { completed: ['notation', 'cross', 'corners'] });
    renderLearning('/courses/course-1/lessons/corners');

    expect(await screen.findByText(/Lesson 03 of 03/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next lesson' })).not.toBeInTheDocument();
  });

  it('completes the lesson and leads to the next one', async () => {
    const { requests } = stubApi({}, UNLOCKED);
    const router = renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));

    expect(await screen.findByText('2 / 3 lessons')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Lesson complete' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`${PATH}/complete`);
    expect(requests).toContain('POST /lessons/cross/complete');
    await userEvent.click(screen.getByRole('link', { name: 'Continue learning' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'First-layer corners' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Complete lesson' })).toBeInTheDocument();
  });

  it('says that the completion is being saved', async () => {
    stubApi({ '/lessons/cross/complete': 'pending' }, UNLOCKED);
    renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));

    expect(screen.getByRole('status')).toHaveTextContent('Saving your progress…');
  });

  it('can be completed again after a failure, or read on', async () => {
    const { answers } = stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    const router = renderLearning(PATH);

    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your progress was not saved.');
    await userEvent.click(screen.getByRole('button', { name: 'Back to lesson' }));
    await userEvent.click(screen.getByRole('button', { name: 'Complete lesson' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your progress was not saved.');
    delete answers['/lessons/cross/complete'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('2 / 3 lessons')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`${PATH}/complete`);
  });

  it('says so at once when there is no connection, instead of waiting for one', async () => {
    stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    onlineManager.setOnline(false);
    await userEvent.click(complete);

    expect(await screen.findByRole('alert')).toHaveTextContent('Your progress was not saved.');
  });

  it('believes the server when only the answer to the completion was lost', async () => {
    const { progress } = stubApi({ '/lessons/cross/complete': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    progress.completed = ['notation', 'cross'];
    await userEvent.click(complete);

    expect(await screen.findByRole('link', { name: 'Next lesson' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can still be read when its opening could not be saved', async () => {
    const { answers, progress } = stubApi({ '/lessons/cross/progress': { status: 500 } }, UNLOCKED);
    renderLearning(PATH);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your lesson progress could not be saved.',
    );
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    delete answers['/lessons/cross/progress'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(progress.opened).toEqual(['cross']);
  });

  it('says which lesson to complete first instead of showing a locked one', async () => {
    const { requests } = stubApi();
    renderLearning('/courses/course-1/lessons/corners');

    expect(await screen.findByText(/complete “Notation” first/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'First-layer corners' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Build a white cross.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Notation' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/notation',
    );
    expect(requests.filter((item) => !item.startsWith('GET'))).toEqual([]);
  });

  it('shows the lock when the lesson was locked after it had been opened', async () => {
    const { progress } = stubApi({}, { ...UNLOCKED, opened: ['cross'] });
    renderLearning(PATH);

    const complete = await screen.findByRole('button', { name: 'Complete lesson' });
    progress.completed = [];
    await userEvent.click(complete);

    expect(await screen.findByText(/complete “Notation” first/)).toBeInTheDocument();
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
      await screen.findByText('Lesson content is not available right now.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to course' })).toBeInTheDocument();
  });

  it('shows the loading state, then an error that can be retried', async () => {
    const { answers } = stubApi({ '/lessons/cross': 'network-error' }, UNLOCKED);
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading the lesson…');
    expect(await screen.findByRole('alert')).toHaveTextContent('The lesson could not be loaded.');
    answers['/lessons/cross'] = { status: 200, body: lesson };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Build a white cross.')).toBeInTheDocument();
  });
});
