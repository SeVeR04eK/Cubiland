import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { PUBLIC_PAGES } from './publicPages';
import { routes } from './routes';

// jsdom has no web workers for the real generator.
vi.mock('cubing/scramble', () => ({
  randomScrambleForEvent: async () => ({ toString: () => "R U R'" }),
}));

describe('PUBLIC_PAGES', () => {
  beforeEach(() => setAuthState('anonymous'));

  it('has a description of its own for every page, short enough to be shown whole', () => {
    expect(new Set(PUBLIC_PAGES.map(({ path }) => path)).size).toBe(PUBLIC_PAGES.length);
    expect(new Set(PUBLIC_PAGES.map(({ title }) => title)).size).toBe(PUBLIC_PAGES.length);
    for (const { path, description } of PUBLIC_PAGES) {
      expect(description.length, path).toBeGreaterThan(60);
      expect(description.length, path).toBeLessThanOrEqual(170);
    }
  });

  it('leads only to pages that exist', () => {
    for (const { path } of PUBLIC_PAGES) {
      expect(matchRoutes(routes, path)?.at(-1)?.route.path, path).not.toBe('*');
    }
  });

  // The title of the course comes from the API.
  it.each(
    [
      '/courses',
      '/algorithms',
      '/algorithms/oll',
      '/algorithms/f2l',
      '/algorithms/pll-t',
      '/algorithms/oll-27',
    ].concat([
      '/practice',
      '/timer',
      '/community',
      '/community/competition',
      '/community/challenges',
      '/community/news',
      '/privacy',
      '/rules',
    ]),
  )('names %s as the page itself does', async (path) => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const page = PUBLIC_PAGES.find((candidate) => candidate.path === path);
    await waitFor(() => expect(document.title).toBe(page?.title));
    expect(router.state.location.pathname).toBe(path);
  });
});
