"""Import module-owned ORM models here so Alembic can discover their tables.

Each business module owns its ORM models. This registry is the single import
point for migration autogeneration; it intentionally contains no domain models
until those modules are implemented.
"""

from src.infrastructure.database.base import Base
from src.modules.identity.infrastructure.models import (
    EmailOutboxModel,
    EmailVerificationTokenModel,
    PasswordResetTokenModel,
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel

__all__ = [
    "Base",
    "EmailOutboxModel",
    "EmailVerificationTokenModel",
    "PasswordResetTokenModel",
    "RefreshSessionModel",
    "RoleModel",
    "UserModel",
    "UserProfileModel",
    "UserRoleModel",
]
