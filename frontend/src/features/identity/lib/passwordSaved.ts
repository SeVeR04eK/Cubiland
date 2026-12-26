/** Router state that replaces the token of a reset link once it has been used. */
export interface PasswordSavedState {
  recovered: true;
}

/** The page that says that a new password is saved and has signed the user out. */
export const PASSWORD_SAVED: { to: string; state: PasswordSavedState } = {
  to: '/reset-password',
  state: { recovered: true },
};
