/** The signed-in user's profile, as returned by GET /users/me. */
export interface CurrentUser {
  id: string;
  username: string;
  display_name: string;
  avatar_media_id: string | null;
  /** False on a server that cannot store pictures. */
  is_avatar_editable: boolean;
  bio: string | null;
  /** Whether the user lets everyone see the profile. */
  is_public: boolean;
  /** Whether an administrator keeps others from seeing it all the same. */
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  /** Email address or username. */
  identifier: string;
  password: string;
}

export interface RegistrationDetails {
  email: string;
  username: string;
  password: string;
  display_name?: string;
}

/** The new account, as returned by POST /auth/register. */
export interface RegisteredAccount {
  id: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
  username: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}
