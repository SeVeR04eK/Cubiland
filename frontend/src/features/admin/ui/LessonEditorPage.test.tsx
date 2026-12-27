import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { pictureUpload, stubPictures } from '@/test/stubPictures';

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
/** At once: every single key would take its time in a page of this size. */
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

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

    fill('Title', 'The first block');
    fill('What the reader can do afterwards', 'Build a block.');
    fill('Text', 'Begin with an edge.');
    await userEvent.click(part('Add a part').getByRole('button', { name: 'Moves' }));
    expect(field('Moves')).toHaveFocus();
    fill('Moves', "R U R'");
    fill('What they do', 'Brings the pair home.');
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

    fill('Title', 'New title');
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

    fill('Text', 'Begin with two edges.');
    await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    const reading = within(screen.getByRole('main'));
    expect(reading.getByRole('heading', { name: 'The first block' })).toBeInTheDocument();
    expect(reading.getByText('Begin with two edges.')).toBeInTheDocument();
    expect(reading.getByRole('button', { name: 'Play all' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Write' }));
    expect(field('Text')).toHaveValue('Begin with two edges.');
  });

  it('uploads a picture and shows it', async () => {
    const { drawImage } = stubPictures();
    const request = 'POST /admin/media';
    const src = '/media/20bcd902-0d47-402c-aaf3-a43ad867b07a';
    const { answers, sent } = await open({ [request]: { status: 503 } });
    await userEvent.click(part('Add a part').getByRole('button', { name: 'Picture' }));
    const file = screen.getByLabelText('Picture file');

    await userEvent.upload(file, pictureUpload('text'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a JPEG, PNG or WebP');
    await userEvent.upload(file, pictureUpload());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('cannot store pictures'),
    );

    answers[request] = { status: 201, body: { src } };
    await userEvent.upload(file, pictureUpload());

    await waitFor(() => expect(field('Picture')).toHaveValue(src));
    expect(document.querySelector(`img[src$="/api/v1${src}"]`)).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({ request, body: expect.any(Blob) });
    // As it is, because it is no larger than a lesson shows it.
    expect(drawImage.mock.lastCall?.slice(1)).toEqual([0, 0, 300, 100]);
  });

  it('waits for a picture before the lesson can be saved', async () => {
    stubPictures();
    const src = '/media/20bcd902-0d47-402c-aaf3-a43ad867b07a';
    const { sent } = await open({ 'POST /admin/media': { status: 201, body: { src } } });
    fill('Title', 'The new block');
    await userEvent.click(part('Add a part').getByRole('button', { name: 'Picture' }));
    let finish: (picture: ImageBitmap) => void = () => {};
    vi.mocked(createImageBitmap).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    await userEvent.upload(screen.getByLabelText('Picture file'), pictureUpload());

    expect(button('Save lesson')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Preview' })).toBeDisabled();
    expect(screen.getByText(/once the picture is uploaded/)).toBeInTheDocument();
    await userEvent.type(field('Title'), '{Enter}');
    expect(sent).toEqual([]);

    finish({ width: 300, height: 100 } as ImageBitmap);
    await waitFor(() => expect(field('Picture')).toHaveValue(src));
    expect(button('Save lesson')).toBeEnabled();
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

  it('does not offer to publish again once the text has changed', async () => {
    await open({ [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT' }) } });
    await userEvent.click(button('Publish'));
    await screen.findAllByText('The change was not saved');

    fireEvent.change(field('Title'), { target: { value: 'Something new' } });

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull());
    expect(field('Title')).toHaveValue('Something new');
  });

  it('goes on from the text that was published', async () => {
    const published = fullLesson({ title: 'Changed by someone else' });
    await open({
      [LESSON]: { status: 200, body: fullLesson({ status: 'DRAFT' }) },
      [`POST ${LESSON}/publish`]: { status: 200, body: published },
    });

    await userEvent.click(button('Publish'));

    await waitFor(() => expect(field('Title')).toHaveValue('Changed by someone else'));
    expect(button('Save lesson')).toBeDisabled();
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
