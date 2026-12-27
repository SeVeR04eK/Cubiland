import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { courseOf, renderAdmin, stubAdminApi } from '../test/fixtures';

const LIST = '/admin/courses';

describe('CoursesPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('lists every course with its status and origin', async () => {
    const items = [
      courseOf({ source: 'FILES' }),
      courseOf({
        id: 'x',
        title: 'ZZ',
        status: 'DRAFT',
        lesson_count: 4,
        published_lesson_count: 0,
      }),
      courseOf({
        id: 'y',
        title: 'Old',
        status: 'ARCHIVED',
        lesson_count: 3,
        published_lesson_count: 2,
      }),
      courseOf({
        id: 'z',
        title: 'New',
        status: 'DRAFT',
        lesson_count: 0,
        published_lesson_count: 0,
      }),
    ];
    stubAdminApi({ [LIST]: { status: 200, body: { items } } });
    renderAdmin('/admin');

    expect(await screen.findByRole('link', { name: 'Roux' })).toHaveAttribute(
      'href',
      '/admin/courses/course-1',
    );
    const rows = screen.getAllByRole('listitem').map((row) => row.textContent);
    expect(rows[0]).toMatch(/^RouxFrom the files, last changed .*3 lessonsPublished$/);
    expect(rows[1]).toMatch(/^ZZEdited here.*4 lessons, none publicDraft$/);
    expect(rows[2]).toMatch(/3 lessons, 2 publicArchived$/);
    expect(rows[3]).toMatch(/No lessonsDraft$/);
  });

  it('adds a course and opens it', async () => {
    const { sent } = stubAdminApi({
      [LIST]: { status: 200, body: { items: [] } },
      [`POST ${LIST}`]: { status: 201, body: courseOf({ sections: [], status: 'DRAFT' }) },
    });
    const router = renderAdmin('/admin');
    expect(await screen.findByText(/There is no course yet/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'New course' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Add course' }));
    expect(dialog.getByText('Enter a title.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Title')).toHaveFocus();
    expect(sent).toEqual([]);

    await userEvent.type(dialog.getByLabelText('Title'), 'Roux');
    await userEvent.type(dialog.getByLabelText('Description'), 'Blocks');
    await userEvent.click(dialog.getByRole('radio', { name: 'Advanced' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Add course' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Roux' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/courses/course-1');
    expect(sent[0]).toEqual({
      request: `POST ${LIST}`,
      body: {
        title: 'Roux',
        description: 'Blocks',
        puzzle: '3×3×3',
        skill_level: 'ADVANCED',
        needs_premium: false,
      },
    });
  });

  it('keeps what was written when the course was not saved', async () => {
    stubAdminApi({ [LIST]: { status: 200, body: { items: [] } } });
    renderAdmin('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'New course' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Title'), 'Roux');
    await userEvent.type(dialog.getByLabelText('Description'), 'Blocks');
    await userEvent.click(dialog.getByRole('button', { name: 'Add course' }));

    expect(await dialog.findByText('The change was not saved.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Title')).toHaveValue('Roux');
  });

  it('can be loaded again after a failure', async () => {
    const { answers } = stubAdminApi({ [LIST]: { status: 500 } });
    renderAdmin('/admin');
    expect(await screen.findByText('The courses did not load')).toBeInTheDocument();

    answers[LIST] = { status: 200, body: { items: [courseOf()] } };
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));
    expect(await screen.findByRole('link', { name: 'Roux' })).toBeInTheDocument();
  });
});
