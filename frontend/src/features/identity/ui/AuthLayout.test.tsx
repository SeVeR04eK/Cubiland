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
    ],
  },
];

describe('AuthLayout', () => {
  it('keeps the page saved by the guard when the Sign in link is used', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, { pathname: '/login', state: { from: '/?x=1#section' } });

    await user.click(screen.getByRole('link', { name: 'Sign in' }));

    expect(screen.getByText('Return to /?x=1#section')).toBeInTheDocument();
  });
});
