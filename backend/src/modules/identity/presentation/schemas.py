from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    username: str = Field(min_length=3, max_length=30)
    display_name: str | None = Field(default=None, max_length=30)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(max_length=128)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=1, max_length=256)


class ResendVerificationRequest(BaseModel):
    email: str


class PasswordResetRequest(BaseModel):
    email: str = Field(max_length=254)


class PasswordResetConfirmRequest(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class EmailChangeRequest(BaseModel):
    new_email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)


class AccountDeletionRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class EmailChangeConfirmRequest(BaseModel):
    token: str = Field(min_length=1, max_length=256)


class AccountProfileResponse(BaseModel):
    id: UUID
    email: str
    is_active: bool
    is_verified: bool
    username: str
    display_name: str
    created_at: datetime
    updated_at: datetime


class AccountResponse(BaseModel):
    email: str
    # None as long as it is the password that the account was created with.
    password_changed_at: datetime | None
    # A new address that still has to be confirmed.
    pending_email: str | None
    # Whether the app shows the way to the admin panel. The API asks for the role
    # itself on every request.
    is_admin: bool


class SessionResponse(BaseModel):
    # Stays the same while the session is refreshed.
    id: UUID
    # None when the browser did not say it.
    browser: str | None
    system: str | None
    last_used_at: datetime
    is_current: bool


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
