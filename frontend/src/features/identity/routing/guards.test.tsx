import { act, screen } from '@testing-library/react';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { setAuthState } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { RequireAuth } from './RequireAuth';
import { RequireGuest } from './RequireGuest';

function LoginProbe() {
  const location = useLocation();
  return <p>Sign-in page from {String((location.state as { from?: string } | null)?.from)}</p>;
}

const routes = [
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: <p>Home</p> },
      { path: '/progress', element: <p>Progress</p> },
    ],
  },
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginProbe /> },
      { path: '/register', element: <p>Registration</p> },
    ],
  },
];

describe('RequireAuth', () => {
  it('renders the page for a signed-in user', () => {
    setAuthState('authenticated');

    renderRoutes(routes, '/progress');

    expect(screen.getByText('Progress')).toBeInTheDocument();
  });

  it.each(['anonymous', 'error'] as const)(
    'sends a %s visitor to sign in, remembering the page',
    (status) => {
      setAuthState(status);

      renderRoutes(routes, '/progress?tab=week#top');

      expect(screen.getByText('Sign-in page from /progress?tab=week#top')).toBeInTheDocument();
    },
  );

  it('waits while the session is unknown', () => {
    setAuthState('unknown');

    renderRoutes(routes, '/progress');

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…');
    expect(screen.queryByText('Progress')).not.toBeInTheDocument();
  });

  it('leaves the page when the session ends', () => {
    setAuthState('authenticated');
    renderRoutes(routes, '/progress');

    act(() => setAuthState('anonymous'));

    expect(screen.getByText('Sign-in page from /progress')).toBeInTheDocument();
  });
});

describe('RequireGuest', () => {
  it('renders the sign-in and registration screens for visitors', () => {
    setAuthState('anonymous');

    renderRoutes(routes, '/register');

    expect(screen.getByText('Registration')).toBeInTheDocument();
  });

  it('sends a signed-in user home', () => {
    setAuthState('authenticated');

    renderRoutes(routes, '/login');

    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('sends a signed-in user on to the page they came for', () => {
    setAuthState('anonymous');
    renderRoutes(routes, '/progress');

    act(() => setAuthState('authenticated'));

    expect(screen.getByText('Progress')).toBeInTheDocument();
  });
});
