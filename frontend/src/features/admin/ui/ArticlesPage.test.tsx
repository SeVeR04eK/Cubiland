import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { articleOf, renderAdmin, stubAdminApi } from '../test/fixtures';

const NEWS = '/admin/news';

describe('ArticlesPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('tells drafts from what readers see', async () => {
    const published = {
      is_published: true,
      slug: 'a-new-record',
      published_at: '2025-12-20T10:00:00Z',
    };
    stubAdminApi({
      [NEWS]: {
        status: 200,
        body: { items: [articleOf(), articleOf({ id: 'two', title: 'Older', ...published })] },
      },
    });
    renderAdmin(NEWS);

    expect(await screen.findByRole('link', { name: 'A new record' })).toHaveAttribute(
      'href',
      '/admin/news/one',
    );
    const [draft, older] = screen
      .getAllByRole('listitem')
      .filter((row) => row.textContent.includes('Last changed'));
    expect(draft).toHaveTextContent(/Draft$/);
    expect(older).toHaveTextContent(/Since 20 Dec 2025Published$/);
  });

  it('says what happens with the first article', async () => {
    stubAdminApi({ [NEWS]: { status: 200, body: { items: [] } } });
    renderAdmin(NEWS);

    expect(await screen.findByText(/There is no article yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New article' })).toHaveAttribute(
      'href',
      '/admin/news/new',
    );
  });

  it('can be loaded again', async () => {
    stubAdminApi({ [NEWS]: { status: 500 } });
    renderAdmin(NEWS);

    expect(await screen.findByText('The news did not load')).toBeInTheDocument();
  });
});
