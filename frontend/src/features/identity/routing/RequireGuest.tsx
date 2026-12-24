import { Navigate, Outlet, useLocation } from 'react-router';

import { safeRedirectPath } from '../lib/redirect';
import { useAuthStore } from '../model/authStore';

/**
 * Layout route for the sign-in and registration screens. A signed-in user
 * has no use for them and goes on to the page they were heading for.
 */
export function RequireGuest() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  // The app waits for the session before it shows any page.
  if (status === 'unknown') return null;

  if (status === 'authenticated') {
    return <Navigate to={safeRedirectPath(location.state)} replace />;
  }

  return <Outlet />;
}
