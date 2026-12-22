import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { lesson, renderLearning, stubApi } from '../test/fixtures';

const PATH = '/courses/course-1/lessons/cross';

describe('LessonPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows every kind of content as plain text', async () => {
    stubApi();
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
  });

  it('marks the current lesson and leads to the next one and the course', async () => {
    stubApi();
    renderLearning(PATH);

    const outline = await screen.findByRole('navigation', { name: 'Course lessons' });
    expect(within(outline).getAllByRole('link')).toHaveLength(3);
    expect(within(outline).getByRole('link', { name: /White cross/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Next lesson' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/corners',
    );
    expect(screen.getByRole('link', { name: 'Back to course' })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
  });

  it('has no next lesson after the last one', async () => {
    stubApi({ '/lessons/corners': { status: 200, body: { ...lesson, id: 'corners' } } });
    renderLearning('/courses/course-1/lessons/corners');

    expect(await screen.findByText(/Lesson 03 of 03/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next lesson' })).not.toBeInTheDocument();
  });

  it('leaves out a block type it does not know', async () => {
    const blocks = [{ type: 'video', url: '/x' }, ...lesson.content.blocks];
    stubApi({
      '/lessons/cross': {
        status: 200,
        body: { ...lesson, content: { ...lesson.content, blocks } },
      },
    });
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
    const { answers } = stubApi({ '/lessons/cross': 'network-error' });
    renderLearning(PATH);

    expect(screen.getByRole('status')).toHaveTextContent('Loading the lesson…');
    expect(await screen.findByRole('alert')).toHaveTextContent('The lesson could not be loaded.');
    answers['/lessons/cross'] = { status: 200, body: lesson };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Build a white cross.')).toBeInTheDocument();
  });
});
