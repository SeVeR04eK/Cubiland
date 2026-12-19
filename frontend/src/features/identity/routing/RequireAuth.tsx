import { Navigate, Outlet, useLocation } from 'react-router';

import type { LoginLocationState } from '../lib/redirect';
import { useAuthStore } from '../model/authStore';
import { SessionPending } from './SessionPending';

/**
 * Layout route for pages that need a signed-in user. Anyone else is sent to
 * the sign-in page, which brings them back here afterwards.
 */
export function RequireAuth() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'unknown') return <SessionPending />;

  if (status !== 'authenticated') {
    const state: LoginLocationState = {
      from: `${location.pathname}${location.search}${location.hash}`,
    };
    return <Navigate to="/login" replace state={state} />;
  }

  return <Outlet />;
}
