import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { LoginLocationState } from '../lib/redirect';
import { renderRoutes } from '../test/renderRoutes';
import { AuthLayout } from './AuthLayout';

function LoginProbe() {
  const from = (useLocation().state as LoginLocationState | null)?.from ?? 'none';
  return <p>Return to {from}</p>;
}

const routes = [
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginProbe /> },
      { path: '/register', element: <p>Registration</p> },
      { path: '/check-email', element: <p>Check email</p> },
    ],
  },
];

describe('AuthLayout', () => {
  it('keeps the page saved by the guard when the Sign in link is used', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, { pathname: '/register', state: { from: '/?x=1#section' } });

    await user.click(screen.getByRole('link', { name: 'Sign in' }));

    expect(screen.getByText('Return to /?x=1#section')).toBeInTheDocument();
  });

  it('links sign-in and registration to each other and offers Cancel', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, '/login');
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/courses');

    await user.click(screen.getByRole('link', { name: 'Create account' }));

    expect(screen.getByText('Registration')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('offers only Sign in on the verification screen', () => {
    renderRoutes(routes, '/check-email');

    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cancel' })).not.toBeInTheDocument();
  });
});
