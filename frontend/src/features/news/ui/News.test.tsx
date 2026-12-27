import { QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommunityLayout } from '@/features/community';
import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { Article } from '../api/newsApi';
import { ArticlePage } from './ArticlePage';
import { NewsPage } from './NewsPage';

const articleOf = (changes: Partial<Article> = {}): Article => ({
  slug: 'a-new-record',
  title: 'A new record',
  text: 'It took 2.76 seconds.\n\nThe one before took longer.',
  source: { name: 'Example', url: 'https://example.com/news' },
  published_at: '2026-12-20T10:00:00Z',
  ...changes,
});
const list = (total: number, ...items: Article[]) => ({
  status: 200,
  body: { items, pagination: { limit: 10, offset: 0, total } },
});

function render(path: string, answers: Parameters<typeof stubApi>[0]) {
  const api = stubApi(answers);
  const client = createTestClient();
  const router = renderRoutes(
    [
      {
        element: (
          <QueryClientProvider client={client}>
            <CommunityLayout />
          </QueryClientProvider>
        ),
        children: [
          { path: '/community', element: <p>Leaderboards page</p> },
          { path: '/community/news', element: <NewsPage /> },
        ],
      },
      {
        path: '/community/news/:slug',
        element: (
          <QueryClientProvider client={client}>
            <ArticlePage />
          </QueryClientProvider>
        ),
      },
    ],
    path,
  );
  return { ...api, router };
}

describe('the news', () => {
  beforeEach(() => {
    setAuthState('anonymous');
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is offered once there is an article', async () => {
    render('/community', { '/news': list(1, articleOf()) });

    await userEvent.click(await screen.findByRole('link', { name: 'News' }));

    expect(await screen.findByRole('link', { name: 'A new record' })).toHaveAttribute(
      'href',
      '/community/news/a-new-record',
    );
  });

  it('is not offered as long as there is none', async () => {
    const { requests } = render('/community', { '/news': list(0) });

    expect(await screen.findByText('Leaderboards page')).toBeInTheDocument();
    await vi.waitFor(() => expect(requests.join()).toContain('/news'));
    expect(screen.queryByRole('link', { name: 'News' })).not.toBeInTheDocument();
  });

  it('says so when someone opens it nevertheless', async () => {
    render('/community/news', { '/news': list(0) });

    expect(await screen.findByText('There is no news yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'News' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows how each article begins', async () => {
    render('/community/news', { '/news': list(1, articleOf()) });

    const heading = await screen.findByRole('heading', { level: 2, name: 'A new record' });
    const row = within(heading.closest('li') as HTMLElement);
    expect(row.getByText('20 December 2026')).toBeInTheDocument();
    expect(row.getByText('It took 2.76 seconds.')).toBeInTheDocument();
    expect(screen.queryByText('The one before took longer.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /news$/ })).not.toBeInTheDocument();
  });

  it('goes on to older news, and keeps the page in the address', async () => {
    const { router } = render('/community/news', { '/news': list(11, articleOf()) });

    await userEvent.click(await screen.findByRole('button', { name: 'Older news' }));

    expect(router.state.location.search).toBe('?page=2');
    expect(await screen.findByRole('button', { name: 'Newer news' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Older news' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Newer news' }));
    expect(router.state.location.search).toBe('');
  });

  it('can be loaded again', async () => {
    const { answers } = render('/community/news', { '/news': { status: 500 } });
    await screen.findByText('The news did not load');

    answers['/news'] = list(1, articleOf());
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(await screen.findByRole('link', { name: 'A new record' })).toBeInTheDocument();
  });

  it('shows a whole article with its source', async () => {
    render('/community/news/a-new-record', {
      '/news/a-new-record': { status: 200, body: articleOf() },
    });

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('A new record');
    expect(document.title).toContain('A new record');
    expect(screen.getByText('The one before took longer.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Example' })).toHaveAttribute(
      'href',
      'https://example.com/news',
    );
  });

  it('names no source for news of its own', async () => {
    render('/community/news/a-new-record', {
      '/news/a-new-record': { status: 200, body: articleOf({ source: null }) },
    });

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/Source/)).not.toBeInTheDocument();
  });

  it('leads on from an article that is not there', async () => {
    render('/community/news/nothing', { '/news/nothing': { status: 404 } });

    expect(await screen.findByText('There is no such article')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the news' })).toHaveAttribute(
      'href',
      '/community/news',
    );
  });
});
