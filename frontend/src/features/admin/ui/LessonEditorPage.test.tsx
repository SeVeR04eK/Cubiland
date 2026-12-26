import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import {
  courseOf,
  fullLesson,
  lessonOf,
  renderAdmin,
  sectionOf,
  stubAdminApi,
} from '../test/fixtures';

const COURSE = '/admin/courses/course-1';
const LESSON = '/admin/lessons/a';
const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => screen.getByRole('textbox', { name });
const part = (name: string) => within(screen.getByRole('group', { name }));

async function open(
  answers: Parameters<typeof stubAdminApi>[0] = {},
  path = `${COURSE}/lessons/a`,
) {
  const api = stubAdminApi({
    [COURSE]: { status: 200, body: courseOf() },
    [LESSON]: { status: 200, body: fullLesson() },
    ...answers,
  });
  const router = renderAdmin(path);
  await screen.findByRole('textbox', { name: 'Title' });
  return { ...api, router };
}

describe('LessonEditorPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('writes a new lesson', async () => {
    const request = 'POST /admin/sections/first/lessons';
    const { sent, router } = await open(
      { [request]: { status: 201, body: fullLesson({ status: 'DRAFT', is_deletable: true }) } },
      `${COURSE}/sections/first/new`,
    );

    await userEvent.click(button('Save lesson'));
    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
    expect(screen.getByText('Enter a text, or remove this part.')).toBeInTheDocument();
    expect(field('Title')).toHaveFocus();
    expect(sent).toEqual([]);

    await userEvent.type(field('Title'), 'The first block');
    await userEvent.type(field('What the reader can do afterwards'), 'Build a block.');
    await userEvent.type(field('Text'), 'Begin with an edge.');
    await userEvent.click(part('Add a part').getByRole('button', { name: 'Moves' }));
    expect(field('Moves')).toHaveFocus();
    await userEvent.type(field('Moves'), "R U R'");
    await userEvent.type(field('What they do'), 'Brings the pair home.');
    await userEvent.click(button('Save lesson'));

    await waitFor(() => expect(router.state.location.pathname).toBe(`${COURSE}/lessons/a`));
    const { title, content } = fullLesson();
    expect(sent).toEqual([{ request, body: { title, content } }]);
    // The new address of the same page, so the way back does not lead to an empty lesson.
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await screen.findByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('saves a change on the text that it began with', async () => {
    const saved = fullLesson({ title: 'New title', updated_at: '2026-12-21T10:00:00Z' });
    const { sent } = await open({ [`PUT ${LESSON}`]: { status: 200, body: saved } });
    expect(button('Save lesson')).toBeDisabled();

    await userEvent.clear(field('Title'));
    await userEvent.type(field('Title'), 'New title');
    await userEvent.click(button('Save lesson'));

    expect(await screen.findByRole('heading', { level: 1, name: 'New title' })).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({ title: 'New title', based_on: fullLesson().updated_at });
    expect(button('Save lesson')).toBeDisabled();

    await userEvent.type(field('Title'), '!');
    await userEvent.click(button('Save lesson'));
    await waitFor(() => expect(sent[1]?.body).toMatchObject({ based_on: saved.updated_at }));
  });

  it('keeps the text when someone else has changed the lesson', async () => {
    await open({ [`PUT ${LESSON}`]: { status: 409 } });
    await userEvent.type(field('Title'), '!');
    await userEvent.click(button('Save lesson'));

    expect(await screen.findByText(/changed somewhere else since you opened it/)).toBeVisible();
    expect(field('Title')).toHaveValue('The first block!');
  });

  it('asks before unsaved text is lost', async () => {
    const { router } = await open();
    await userEvent.type(field('Title'), '!');
    const unload = new Event('beforeunload', { cancelable: true });
    fireEvent(window, unload);
    expect(unload.defaultPrevented).toBe(true);

    await act(() => router.navigate('/learn'));
    await userEvent.click(button('Keep writing'));
    expect(field('Title')).toHaveValue('The first block!');

    await act(() => router.navigate('/learn'));
    await userEvent.click(button('Leave without saving'));
    expect(await screen.findByText('Learn page')).toBeInTheDocument();
  });

  it('lets go of a page without changes at once', async () => {
    const { router } = await open();
    await userEvent.type(field('Title'), '!{Backspace}');
    await act(() => router.navigate('/learn'));
    expect(await screen.findByText('Learn page')).toBeInTheDocument();
  });

  it('shows the lesson as readers will see it, once nothing is wrong', async () => {
    await open();
    await userEvent.clear(field('Text'));
    await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    expect(field('Text')).toHaveFocus();

    await userEvent.type(field('Text'), 'Begin with two edges.');
    await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    const reading = within(screen.getByRole('main'));
    expect(reading.getByRole('heading', { name: 'The first block' })).toBeInTheDocument();
    expect(reading.getByText('Begin with two edges.')).toBeInTheDocument();
    expect(reading.getByRole('button', { name: 'Play all' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Write' }));
    expect(field('Text')).toHaveValue('Begin with two edges.');
  });

  it('moves and removes parts without losing the focus', async () => {
    await open();
    await userEvent.click(button('Move Text 1 down'));
    expect(button('Move Text 2 up')).toHaveFocus();
    expect(part('Moves 1').getByRole('textbox', { name: 'Moves' })).toHaveValue("R U R'");

    await userEvent.click(button('Remove Text 2'));
    expect(button('Remove Moves 1')).toHaveFocus();
    await userEvent.click(button('Remove Moves 1'));
    expect(part('Add a part').getByRole('button', { name: 'Text' })).toHaveFocus();
    await userEvent.click(button('Save lesson'));
    expect(screen.getByText('A lesson needs some content.')).toBeInTheDocument();
  });

  it('publishes and withdraws a lesson, but not with unsaved text', async () => {
    const draft = fullLesson({ status: 'DRAFT' });
    const { sent } = await open({
      [LESSON]: { status: 200, body: draft },
      [`POST ${LESSON}/publish`]: { status: 200, body: fullLesson() },
      [`POST ${LESSON}/unpublish`]: { status: 200, body: draft },
    });
    await userEvent.type(field('Title'), '!');
    expect(button('Publish')).toBeDisabled();
    expect(screen.getByText(/Save your changes before you publish/)).toBeInTheDocument();

    await userEvent.type(field('Title'), '{Backspace}');
    await userEvent.click(button('Publish'));
    await userEvent.click(await screen.findByRole('button', { name: 'Take offline' }));
    await userEvent.click(button('Make it a draft'));

    expect(await screen.findByRole('button', { name: 'Publish' })).toBeEnabled();
    expect(sent.map(({ request }) => request)).toEqual([
      `POST ${LESSON}/publish`,
      `POST ${LESSON}/unpublish`,
    ]);
  });

  it('says why a lesson cannot be published or withdrawn', async () => {
    const sections = [sectionOf('first', [lessonOf('a')])];
    await open({ [COURSE]: { status: 200, body: courseOf({ sections }) } });
    expect(button('Take offline')).toBeDisabled();
    expect(screen.getByText(/This is the only public lesson/)).toBeInTheDocument();
  });

  it('waits for the course before it publishes a lesson', async () => {
    await open({
      [COURSE]: { status: 200, body: courseOf({ status: 'DRAFT' }) },
      [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT', is_deletable: true }) },
    });
    expect(button('Publish')).toBeDisabled();
    expect(screen.getByText('The lesson can be published once its course is.')).toBeInTheDocument();
  });

  it('deletes a draft and goes back to the course', async () => {
    const { sent, router } = await open({
      [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT', is_deletable: true }) },
      [`DELETE ${LESSON}`]: { status: 200, body: courseOf() },
    });
    await userEvent.click(button('Delete'));
    await userEvent.click(button('Delete lesson'));

    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE));
    expect(sent.map(({ request }) => request)).toEqual([`DELETE ${LESSON}`]);
  });

  it('goes back to the course as well if only the second attempt deletes it', async () => {
    const { answers, router } = await open({
      [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT', is_deletable: true }) },
      [`DELETE ${LESSON}`]: { status: 503 },
    });
    await userEvent.click(button('Delete'));
    await userEvent.click(button('Delete lesson'));
    const again = await screen.findByRole('button', { name: 'Try again' });

    answers[`DELETE ${LESSON}`] = { status: 200, body: courseOf() };
    await userEvent.click(again);

    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE));
  });

  it('shows the text of someone else that is published with the lesson', async () => {
    const theirs = fullLesson({ title: 'Their title' });
    await open({
      [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT' }) },
      [`POST ${LESSON}/publish`]: { status: 200, body: theirs },
    });

    await userEvent.click(button('Publish'));

    await waitFor(() => expect(field('Title')).toHaveValue('Their title'));
    expect(button('Save lesson')).toBeDisabled();
  });
});
