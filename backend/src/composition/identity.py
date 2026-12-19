"""Cross-module wiring for the identity module.

Only the composition root (this package) knows both Identity and the module
implementing its ``AccountProfiles`` port, so Identity itself never imports
User Profiles.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from src.modules.user_profiles.application.account_profiles import (
    UserProfilesAccountProfiles,
)
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)


def build_identity_unit_of_work(session: AsyncSession) -> SqlAlchemyIdentityUnitOfWork:
    # The profiles repository shares the unit of work's session, which is what
    # makes account and profile creation one transaction.
    return SqlAlchemyIdentityUnitOfWork(
        session,
        UserProfilesAccountProfiles(SqlAlchemyUserProfileRepository(session)),
    )
