import { render, screen } from '@testing-library/react';
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RouteErrorPage } from './pages/RouteErrorPage';
import { routes } from './routes';

function renderAt(path: string, routeTable = routes) {
  const router = createMemoryRouter(routeTable, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

function Broken(): never {
  throw new Error('Broken screen');
}

describe('routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the home page at /', () => {
    renderAt('/');

    expect(screen.getByRole('heading', { name: 'Cubiland' })).toBeInTheDocument();
  });

  it('renders the not found page for an unknown path', () => {
    renderAt('/does-not-exist');

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
  });

  it('serves the design system gallery in development', async () => {
    renderAt('/design-system');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Design system' }),
    ).toBeInTheDocument();
  });

  it('renders the route error page when a screen throws', () => {
    // React Router and React log the thrown error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const withBrokenRoute: RouteObject[] = [
      {
        path: '/',
        errorElement: <RouteErrorPage />,
        children: [{ path: 'broken', element: <Broken /> }],
      },
    ];

    renderAt('/broken', withBrokenRoute);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This page could not be displayed.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
  });
});
