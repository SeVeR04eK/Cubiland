import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { returnToTab } from '@/features/learning/test/fixtures';

import type { AdminCourseOutline } from '../api/types';
import { courseOf, lessonOf, renderAdmin, sectionOf, stubAdminApi } from '../test/fixtures';

const COURSE = '/admin/courses/course-1';
const button = (name: string) => screen.getByRole('button', { name });
const dialog = () => within(screen.getByRole('dialog'));

/** Opens the course, and answers these requests with the course as it is afterwards. */
async function open(course: AdminCourseOutline, saved: Record<string, AdminCourseOutline> = {}) {
  const api = stubAdminApi({
    [COURSE]: { status: 200, body: course },
    ...Object.fromEntries(
      Object.entries(saved).map(([request, body]) => [request, { status: 200, body }]),
    ),
  });
  const router = renderAdmin(COURSE);
  await screen.findByRole('heading', { level: 1, name: course.title });
  return { ...api, router };
}

describe('CourseEditorPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the course with its sections and lessons', async () => {
    await open(courseOf({ source: 'FILES' }));

    expect(screen.getByText(/This course comes from the files/)).toBeInTheDocument();
    const section = within(screen.getByRole('region', { name: 'Section first' }));
    expect(section.getByRole('link', { name: 'Lesson a' })).toHaveAttribute(
      'href',
      '/admin/courses/course-1/lessons/a',
    );
    expect(section.getByRole('link', { name: 'Write a lesson' })).toHaveAttribute(
      'href',
      '/admin/courses/course-1/sections/first/new',
    );
    // Published lessons are only archived, so their section cannot be deleted.
    expect(section.queryByRole('button', { name: /^Delete the section/ })).not.toBeInTheDocument();
  });

  it('moves a lesson into the next section and keeps the focus on it', async () => {
    const request = 'PUT /admin/sections/second/lessons/order';
    const after = courseOf({
      sections: [
        sectionOf('first', [lessonOf('a')]),
        sectionOf('second', [lessonOf('b'), lessonOf('c')]),
      ],
    });
    const { sent } = await open(courseOf(), { [request]: after });

    await userEvent.click(button('Move Lesson b down'));

    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: 'Section second' })).getByText('Lesson b'),
      ).toBeInTheDocument(),
    );
    expect(sent).toEqual([{ request, body: { ids: ['b', 'c'] } }]);
    expect(button('Move Lesson b down')).toHaveFocus();
    expect(button('Move Lesson a up')).toBeDisabled();
    expect(button('Move Lesson c down')).toBeDisabled();
  });

  it('moves a section to the top, and the focus to the button that is left', async () => {
    const request = `PUT ${COURSE}/sections/order`;
    const { sections } = courseOf();
    const after = courseOf({ sections: sections.toReversed() });
    const { sent } = await open(courseOf(), { [request]: after });

    await userEvent.click(button('Move Section second up'));

    await waitFor(() => expect(button('Move Section second up')).toBeDisabled());
    expect(sent).toEqual([{ request, body: { ids: ['second', 'first'] } }]);
    expect(button('Move Section second down')).toHaveFocus();
  });

  it('asks about the drafts before it publishes a course', async () => {
    const sections = [sectionOf('first', [lessonOf('a'), lessonOf('b', { status: 'DRAFT' })])];
    const request = `POST ${COURSE}/publish`;
    const { sent } = await open(courseOf({ status: 'DRAFT', sections }), {
      [request]: courseOf({ sections }),
    });

    await userEvent.click(button('Publish'));
    expect(dialog().getByText(/It has a draft, which nobody sees/)).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('checkbox', { name: 'Publish the draft as well' }));
    await userEvent.click(button('Publish course'));

    expect(await screen.findByRole('button', { name: 'Take offline' })).toBeInTheDocument();
    expect(sent).toEqual([{ request, body: { with_lessons: false } }]);
  });

  it('publishes all drafts if there is nothing else in the course', async () => {
    const sections = [sectionOf('first', [lessonOf('a', { status: 'DRAFT', is_deletable: true })])];
    const request = `POST ${COURSE}/publish`;
    const { sent } = await open(courseOf({ status: 'DRAFT', sections }), { [request]: courseOf() });

    await userEvent.click(button('Publish'));
    expect(dialog().queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(button('Publish course'));

    await waitFor(() => expect(sent).toEqual([{ request, body: { with_lessons: true } }]));
  });

  it('cannot publish a course without lessons', async () => {
    await open(courseOf({ status: 'DRAFT', sections: [], is_deletable: true }));
    expect(button('Publish')).toBeDisabled();
  });

  it('takes a course offline as a draft or archived', async () => {
    const request = `POST ${COURSE}/archive`;
    const { sent } = await open(courseOf(), { [request]: courseOf({ status: 'ARCHIVED' }) });

    await userEvent.click(button('Take offline'));
    expect(dialog().getByText(/What people have finished in it stays saved/)).toBeInTheDocument();
    await userEvent.click(button('Archive it'));

    expect(await screen.findByRole('button', { name: 'Make it a draft' })).toBeInTheDocument();
    expect(sent.map((each) => each.request)).toEqual([request]);
  });

  it('deletes a course that was never published, after a question', async () => {
    const sections = [sectionOf('first', [lessonOf('a', { status: 'DRAFT', is_deletable: true })])];
    const { answers, sent, router } = await open(
      courseOf({ status: 'DRAFT', is_deletable: true, sections }),
    );
    answers[`DELETE ${COURSE}`] = { status: 204 };
    answers['/admin/courses'] = { status: 200, body: { items: [] } };

    await userEvent.click(button('Delete'));
    expect(dialog().getByText(/Its 1 lesson will be deleted with it/)).toBeInTheDocument();
    await userEvent.click(button('Delete course'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(sent.map(({ request }) => request)).toEqual([`DELETE ${COURSE}`]);
  });

  it('edits the details of the course', async () => {
    const { sent } = await open(courseOf(), { [`PUT ${COURSE}`]: courseOf({ title: 'Roux 2' }) });

    await userEvent.click(button('Edit details'));
    await userEvent.type(dialog().getByLabelText('Title'), ' 2');
    await userEvent.click(button('Save course'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Roux 2' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent[0]?.body).toEqual({
      title: 'Roux 2',
      description: 'Blocks first, then the last layer.',
      puzzle: '3×3×3',
      skill_level: 'INTERMEDIATE',
      needs_premium: false,
    });
  });

  it('puts the course into Premium, where there is Premium', async () => {
    const { sent } = stubAdminApi({
      '/features': { status: 200, body: { chat: false, premium: true } },
      [COURSE]: { status: 200, body: courseOf() },
      [`PUT ${COURSE}`]: { status: 200, body: courseOf({ needs_premium: true }) },
    });
    renderAdmin(COURSE);
    await screen.findByRole('heading', { level: 1, name: 'Roux' });

    await userEvent.click(button('Edit details'));
    await userEvent.click(await dialog().findByRole('checkbox', { name: 'Lessons need Premium' }));
    await userEvent.click(button('Save course'));

    expect(await screen.findByText(/Intermediate, 3×3×3, Premium/)).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({ needs_premium: true });
  });

  it('adds, edits and deletes a section', async () => {
    const empty = sectionOf('new', []);
    const { sections } = courseOf();
    const { sent } = await open(courseOf(), {
      [`POST ${COURSE}/sections`]: courseOf({ sections: [...sections, empty] }),
      'PUT /admin/sections/new': courseOf({ sections: [...sections, { ...empty, title: 'End' }] }),
      'DELETE /admin/sections/new': courseOf(),
    });

    await userEvent.click(button('Add a section'));
    await userEvent.click(button('Add section'));
    expect(dialog().getByText('Enter a title.')).toBeInTheDocument();
    await userEvent.type(dialog().getByLabelText('Title'), 'Section new');
    await userEvent.click(button('Add section'));
    await screen.findByRole('region', { name: 'Section new' });

    await userEvent.click(button('Edit the section Section new'));
    expect(dialog().getByLabelText('Title')).toHaveValue('Section new');
    await userEvent.clear(dialog().getByLabelText('Title'));
    await userEvent.type(dialog().getByLabelText('Title'), 'End');
    await userEvent.click(button('Save section'));
    await screen.findByRole('region', { name: 'End' });

    await userEvent.click(button('Delete the section End'));
    await userEvent.click(button('Delete section'));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'End' })).not.toBeInTheDocument(),
    );
    expect(sent.map(({ body }) => body)).toEqual([
      { title: 'Section new', description: null },
      { title: 'End', description: null },
      undefined,
    ]);

    // The next one begins empty.
    await userEvent.click(button('Add a section'));
    expect(dialog().getByLabelText('Title')).toHaveValue('');
  });

  it('begins with what is stored each time the details are opened', async () => {
    const { answers } = await open(courseOf(), { [`PUT ${COURSE}`]: courseOf({ title: 'Mine' }) });
    await userEvent.click(button('Edit details'));
    await userEvent.type(dialog().getByLabelText('Title'), '!');
    await userEvent.click(button('Save course'));
    await screen.findByRole('heading', { level: 1, name: 'Mine' });

    answers[COURSE] = { status: 200, body: courseOf({ title: 'Theirs' }) };
    returnToTab();
    await screen.findByRole('heading', { level: 1, name: 'Theirs' });

    await userEvent.click(button('Edit details'));
    expect(dialog().getByLabelText('Title')).toHaveValue('Theirs');
  });

  it('loads the course again when a change does not fit any more', async () => {
    const { answers } = await open(courseOf());
    answers[`PUT ${COURSE}/sections/order`] = { status: 409 };
    answers[COURSE] = { status: 200, body: courseOf({ title: 'Changed elsewhere' }) };

    await userEvent.click(button('Move Section second up'));

    expect(await screen.findByText('The change does not fit any more')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Changed elsewhere' })).toBeInTheDocument();
  });
});
