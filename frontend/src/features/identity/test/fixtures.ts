import type { CurrentUser } from '../api/types';
import { useAuthStore } from '../model/authStore';

export const testUser: CurrentUser = {
  id: '6f1c2a54-0d8e-4b8f-9d3a-1f2e3d4c5b6a',
  username: 'speedy',
  display_name: 'Speedy Cuber',
  avatar_media_id: null,
  is_avatar_editable: true,
  bio: null,
  is_public: false,
  is_hidden: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

export function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

export function tokenResponse(token = 'access-1'): Response {
  return jsonResponse(200, { access_token: token, token_type: 'bearer', expires_in: 900 });
}

/** Puts the auth store in a known state without calling the API. */
export function setAuthState(
  status: 'unknown' | 'authenticated' | 'anonymous' | 'error',
  user: CurrentUser | null = status === 'authenticated' ? testUser : null,
): void {
  useAuthStore.setState({ status, problem: null, user, signOutReason: null });
}
