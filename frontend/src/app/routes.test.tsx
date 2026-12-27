import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';

import { AppLayout } from './layout/AppLayout';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { routes } from './routes';

// jsdom has no web workers for the real generator.
vi.mock('cubing/scramble', () => ({
  randomScrambleForEvent: async () => ({ toString: () => "R U R'" }),
}));

function renderAt(path: string, routeTable = routes) {
  const router = createMemoryRouter(routeTable, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** A link of the navigation; the page can have one with the same name. */
const mainLink = (name: string) =>
  within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name });

function Broken(): never {
  throw new Error('Broken screen');
}

describe('routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the home page at / for a signed-in user', () => {
    setAuthState('authenticated');

    renderAt('/');

    expect(screen.getByText('Loading your overview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Account menu/ })).toBeInTheDocument();
  });

  it.each([
    ['/account', 'Speedy Cuber'],
    ['/account/edit', 'Edit profile'],
    ['/account/email', 'Change email'],
    ['/account/password', 'Change password'],
    ['/settings', 'Settings'],
    ['/profile/coins', 'Speedy Cuber'],
  ])('shows %s to signed-in users only', async (path, heading) => {
    vi.spyOn(window, 'fetch').mockImplementation((input) =>
      String(input).endsWith('/auth/account')
        ? Promise.resolve(jsonResponse(200, { has_password: true }))
        : new Promise(() => {}),
    );
    setAuthState('authenticated');
    renderAt(path);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    cleanup();

    setAuthState('anonymous');
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a signed-out visitor at / where to begin', () => {
    setAuthState('anonymous');

    renderAt('/');

    const banner = within(screen.getByRole('banner'));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Solve the cube. Then get fast.' }),
    ).toBeInTheDocument();
    expect(banner.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: /^Account menu/ })).not.toBeInTheDocument();
  });

  it('renders the registration page for a signed-out visitor', () => {
    setAuthState('anonymous');

    renderAt('/register');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create your account' }),
    ).toBeInTheDocument();
  });

  it('sends a signed-in user from /login to the home page', () => {
    setAuthState('authenticated');

    renderAt('/login');

    expect(screen.getByRole('button', { name: /^Account menu/ })).toBeInTheDocument();
  });

  it.each(['anonymous', 'authenticated'] as const)(
    'opens an emailed verification link when %s',
    async (status) => {
      setAuthState(status);
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 })),
      );

      renderAt('/verify-email?token=abc');

      expect(
        await screen.findByRole('heading', { name: 'Your email is confirmed' }),
      ).toBeInTheDocument();
      vi.unstubAllGlobals();
    },
  );

  it.each([
    [true, 'Courses'],
    [false, 'This piece does not belong here'],
  ])('opens the admin panel for administrators only: %s', async (is_admin, heading) => {
    setAuthState('authenticated');
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) =>
        Promise.resolve(
          String(input).endsWith('/auth/account')
            ? jsonResponse(200, { is_admin })
            : jsonResponse(200, { items: [] }),
        ),
      ),
    );
    renderAt('/admin');

    // The panel is loaded on its own, which takes a moment.
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }, { timeout: 5000 }),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  describe('courses', () => {
    beforeEach(() => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(() => new Promise(() => {})),
      );
      vi.stubGlobal('scrollTo', vi.fn());
    });
    afterEach(() => vi.unstubAllGlobals());

    it.each(['/courses', '/courses/course-1'])('opens %s for users and for visitors', (path) => {
      setAuthState('authenticated');
      renderAt(path);
      expect(mainLink('Learn')).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('status')).toHaveTextContent('Loading');
      cleanup();

      setAuthState('anonymous');
      renderAt(path);
      expect(mainLink('Learn')).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
      expect(screen.getByRole('status')).toHaveTextContent('Loading');
    });

    it.each([
      ['/courses/course-1/lessons/lesson-1', 'Loading the lesson'],
      ['/courses/course-1/lessons/lesson-1/complete', 'Loading your lessons'],
    ])('opens %s for signed-in users only', (path, loading) => {
      setAuthState('authenticated');
      renderAt(path);
      expect(screen.getByRole('status')).toHaveTextContent(loading);
      cleanup();

      setAuthState('anonymous');
      renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    });
  });

  describe('algorithms', () => {
    it.each([
      ['/algorithms', 'PLL 21'],
      ['/algorithms/oll', 'OLL 57'],
      ['/algorithms/f2l', 'F2L 41'],
    ])('opens %s for users and for visitors', (path, tab) => {
      for (const status of ['anonymous', 'authenticated'] as const) {
        setAuthState(status);
        renderAt(path);

        expect(screen.getByRole('heading', { level: 1, name: 'Algorithms' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
        expect(mainLink('Algorithms')).toHaveAttribute('aria-current', 'page');
        cleanup();
      }
    });
  });

  it('leads back from a case to the list where it was chosen', () => {
    setAuthState('anonymous');
    renderAt('/algorithms/oll-33?q=T');

    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'OLL' })).toHaveAttribute(
      'href',
      '/algorithms/oll?q=T&case=oll-33',
    );
    expect(mainLink('Algorithms')).toHaveAttribute('aria-current', 'page');
  });

  describe('timer', () => {
    beforeEach(() => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(() => new Promise(() => {})),
      );
      vi.stubGlobal('scrollTo', vi.fn());
    });
    afterEach(() => vi.unstubAllGlobals());

    it('is open to a visitor, who can sign in from it', async () => {
      setAuthState('anonymous');
      renderAt('/timer');

      expect(await screen.findByRole('timer')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Cubiland' })).toBeInTheDocument();
      expect(mainLink('Timer')).toHaveAttribute('aria-current', 'page');
      expect(
        within(screen.getByRole('banner')).getByRole('link', { name: 'Sign in' }),
      ).toHaveAttribute('href', '/login');
    });

    it('is marked in the navigation for a signed-in user', async () => {
      setAuthState('authenticated');
      renderAt('/timer');

      expect(await screen.findByRole('timer')).toBeInTheDocument();
      expect(mainLink('Timer')).toHaveAttribute('aria-current', 'page');
    });

    it.each([
      '/statistics',
      '/statistics/history',
      '/statistics/history/solve-1',
      '/statistics/ao5',
    ])('opens %s for a signed-in user and sends a visitor to sign in', (path) => {
      setAuthState('authenticated');
      renderAt(path);
      expect(mainLink('Statistics')).toHaveAttribute('aria-current', 'page');
      cleanup();

      setAuthState('anonymous');
      renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    });

    it.each([
      ['/timer/history', '/statistics/history'],
      ['/timer/history/solve-1?session=all', '/statistics/history/solve-1'],
      ['/timer/history?session=main', '/statistics/history?session=main'],
    ])('leads from the old address %s to %s', async (old, address) => {
      setAuthState('authenticated');
      const router = renderAt(old);

      await waitFor(() =>
        expect(router.state.location.pathname + router.state.location.search).toBe(address),
      );
    });
  });

  it('renders the not found page for an unknown path', () => {
    renderAt('/does-not-exist');

    expect(
      screen.getByRole('heading', { level: 1, name: 'This piece does not belong here' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the overview' })).toHaveAttribute('href', '/');
    expect(mainLink('Learn')).toBeInTheDocument();
  });

  it('serves the design system gallery in development', async () => {
    renderAt('/design-system');

    expect(
      // Its code loads only now, which takes a while on a busy machine.
      await screen.findByRole('heading', { level: 1, name: 'Design system' }, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('renders the route error page when a screen throws', () => {
    // React Router and React log the thrown error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const withBrokenRoute: RouteObject[] = [
      {
        element: <AppLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [{ path: 'broken', element: <Broken /> }],
          },
        ],
      },
    ];

    renderAt('/broken', withBrokenRoute);

    expect(
      screen.getByRole('heading', { level: 1, name: 'The page got stuck' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load it again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the overview' })).toHaveAttribute('href', '/');
    expect(mainLink('Timer')).toBeInTheDocument();
  });
});
