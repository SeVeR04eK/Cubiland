import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { articleOf, renderAdmin, stubAdminApi } from '../test/fixtures';

const NEWS = '/admin/news';
const ARTICLE = `${NEWS}/one`;
const LATER = '2026-12-21T10:00:00Z';
const PUBLISHED = { is_published: true, slug: 'a-new-record', published_at: LATER };

const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => screen.getByRole('textbox', { name });
/** At once: every single key would take its time in a page of this size. */
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

async function open(
  answers: Parameters<typeof stubAdminApi>[0] = {},
  path = ARTICLE,
  article = articleOf(),
) {
  const api = stubAdminApi({
    [NEWS]: { status: 200, body: { items: [] } },
    [ARTICLE]: { status: 200, body: article },
    ...answers,
  });
  const router = renderAdmin(path);
  await screen.findByRole('textbox', { name: 'Title' });
  return { ...api, router };
}

describe('ArticleEditorPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('writes a new article', async () => {
    const { sent, router } = await open(
      { [`POST ${NEWS}`]: { status: 201, body: articleOf() } },
      `${NEWS}/new`,
    );

    await userEvent.click(button('Save article'));
    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
    expect(field('Title')).toHaveFocus();

    fill('Title', 'A new record');
    fill('Text', 'It took 2.76 seconds.');
    fill('Source', 'Example');
    await userEvent.click(button('Save article'));
    expect(screen.getByText(/Enter a whole address/)).toBeInTheDocument();
    expect(field('Address of the source')).toHaveFocus();
    expect(sent).toEqual([]);

    fill('Address of the source', 'https://example.com/news');
    await userEvent.click(button('Save article'));

    await waitFor(() => expect(router.state.location.pathname).toBe(ARTICLE));
    expect(sent).toEqual([
      {
        request: `POST ${NEWS}`,
        body: {
          title: 'A new record',
          text: 'It took 2.76 seconds.',
          source: { name: 'Example', url: 'https://example.com/news' },
        },
      },
    ]);
    // The new address of the same page, so the way back does not lead to an empty article.
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeEnabled();
  });

  it('saves a change on the text that it began with', async () => {
    const saved = articleOf({ title: 'New title', updated_at: LATER });
    const { sent } = await open({ [`PUT ${ARTICLE}`]: { status: 200, body: saved } });
    expect(button('Save article')).toBeDisabled();

    fill('Title', 'New title');
    expect(button('Publish')).toBeDisabled();
    await userEvent.click(button('Save article'));

    expect(await screen.findByRole('heading', { level: 1, name: 'New title' })).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({
      title: 'New title',
      based_on: articleOf().updated_at,
    });
    expect(button('Save article')).toBeDisabled();
  });

  it('keeps the text when someone else has changed the article', async () => {
    await open({ [`PUT ${ARTICLE}`]: { status: 409 } });
    fill('Text', 'My text.');
    await userEvent.click(button('Save article'));

    expect(await screen.findByText(/changed somewhere else since you opened it/)).toBeVisible();
    expect(field('Text')).toHaveValue('My text.');
  });

  it('publishes an article and takes it offline again', async () => {
    const { sent } = await open({
      [`POST ${ARTICLE}/publish`]: {
        status: 200,
        body: articleOf({ ...PUBLISHED, updated_at: LATER, text: 'Corrected by someone else.' }),
      },
      [`POST ${ARTICLE}/unpublish`]: { status: 200, body: articleOf() },
    });

    await userEvent.click(button('Publish'));
    expect(await screen.findByRole('link', { name: 'see it online' })).toHaveAttribute(
      'href',
      '/community/news/a-new-record',
    );
    // What is online now, and not what was there when the page was opened.
    expect(field('Text')).toHaveValue('Corrected by someone else.');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

    await userEvent.click(button('Take offline'));
    expect(await screen.findByText('Draft, which only administrators see')).toBeInTheDocument();
    expect(sent.map(({ request }) => request)).toEqual([
      `POST ${ARTICLE}/publish`,
      `POST ${ARTICLE}/unpublish`,
    ]);
  });

  it('says so when an article could not be published, and tries it again', async () => {
    const { answers } = await open();
    await userEvent.click(button('Publish'));

    expect((await screen.findAllByText('The change was not saved'))[0]).toBeInTheDocument();
    expect(button('Publish')).toBeEnabled();

    const body = articleOf({ ...PUBLISHED, updated_at: LATER, text: 'Corrected.' });
    answers[`POST ${ARTICLE}/publish`] = { status: 200, body };
    await userEvent.click(button('Try again'));

    await waitFor(() => expect(field('Text')).toHaveValue('Corrected.'));
  });

  it('does not offer to publish again once the text has changed', async () => {
    await open();
    await userEvent.click(button('Publish'));
    await screen.findAllByText('The change was not saved');

    fill('Text', 'Something new.');

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull());
    expect(field('Text')).toHaveValue('Something new.');
  });

  it('tries again what failed last', async () => {
    const { sent } = await open();
    await userEvent.click(button('Publish'));
    await screen.findAllByText('The change was not saved');
    await userEvent.click(button('Delete'));
    const question = () => within(screen.getByRole('dialog', { name: 'Delete this article?' }));
    await userEvent.click(question().getByRole('button', { name: 'Delete article' }));
    await waitFor(() => expect(sent).toHaveLength(2));

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(question().getByRole('button', { name: 'Delete article' })).toBeInTheDocument();
    expect(sent).toHaveLength(2);
  });

  it('deletes a draft after a question', async () => {
    const { sent, router } = await open({ [`DELETE ${ARTICLE}`]: { status: 204 } });
    await userEvent.click(button('Delete'));
    const question = within(screen.getByRole('dialog', { name: 'Delete this article?' }));
    await userEvent.click(question.getByRole('button', { name: 'Delete article' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(NEWS));
    expect(sent).toEqual([{ request: `DELETE ${ARTICLE}` }]);
  });

  it('shows the article as readers will see it, once nothing is wrong', async () => {
    await open();
    fill('Text', '');
    await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    expect(field('Text')).toHaveFocus();

    fill('Text', 'First.\n\nSecond.');
    await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));

    const article = within(screen.getByRole('article'));
    expect(article.getByRole('heading', { name: 'A new record' })).toBeInTheDocument();
    expect(article.getByText('First.')).toBeInTheDocument();
    expect(article.getByText('Second.')).toBeInTheDocument();
  });

  it('asks before unsaved text is lost', async () => {
    const { router } = await open();
    fill('Title', 'Something else');

    await act(() => router.navigate('/learn'));
    await userEvent.click(button('Keep writing'));
    expect(field('Title')).toHaveValue('Something else');

    await act(() => router.navigate('/learn'));
    await userEvent.click(button('Leave without saving'));
    expect(await screen.findByText('Learn page')).toBeInTheDocument();
  });
});
