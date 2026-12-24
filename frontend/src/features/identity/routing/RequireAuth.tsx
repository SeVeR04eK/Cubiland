import { Navigate, Outlet, useLocation } from 'react-router';

import type { LoginLocationState } from '../lib/redirect';
import { useAuthStore } from '../model/authStore';

/**
 * Layout route for pages that need a signed-in user. Anyone else is sent to
 * the sign-in page, which brings them back here afterwards.
 */
export function RequireAuth() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  // The app waits for the session before it shows any page.
  if (status === 'unknown') return null;

  if (status !== 'authenticated') {
    const state: LoginLocationState = {
      from: `${location.pathname}${location.search}${location.hash}`,
    };
    return <Navigate to="/login" replace state={state} />;
  }

  return <Outlet />;
}
