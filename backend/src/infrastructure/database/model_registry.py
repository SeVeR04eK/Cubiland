"""Import module-owned ORM models here so Alembic can discover their tables.

Each business module owns its ORM models. This registry is the single import
point for migration autogeneration; it intentionally contains no domain models
until those modules are implemented.
"""

from src.infrastructure.database.base import Base
from src.modules.algorithms.infrastructure.models import (
    AlgorithmAttemptModel,
    CaseMarkModel,
    ChosenAlgorithmModel,
)
from src.modules.analytics.infrastructure.models import DailyCountModel
from src.modules.community.infrastructure.models import (
    CompetitionEntryModel,
    CompetitionModel,
    FriendLinkModel,
    FriendModel,
    MessageModel,
    ReportModel,
    StandingModel,
)
from src.modules.identity.infrastructure.models import (
    EmailChangeModel,
    EmailOutboxModel,
    EmailVerificationTokenModel,
    PasswordResetTokenModel,
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.learning.infrastructure.models import (
    CourseModel,
    CourseSectionModel,
    LessonModel,
    UserLessonProgressModel,
)
from src.modules.media.infrastructure.models import MediaAssetModel
from src.modules.news.infrastructure.models import ArticleModel
from src.modules.practice.infrastructure.models import DrillResultModel
from src.modules.premium.infrastructure.models import PremiumAccountModel
from src.modules.progression.infrastructure.models import (
    AchievementAwardModel,
    CompletedChallengeModel,
    GoalModel,
)
from src.modules.reminders.infrastructure.models import LessonReminderModel
from src.modules.shop.infrastructure.models import CoinEntryModel, LookModel
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.modules.user_profiles.infrastructure.models import (
    UserProfileModel,
    UserSettingsModel,
)

__all__ = [
    "AchievementAwardModel",
    "AlgorithmAttemptModel",
    "Base",
    "ArticleModel",
    "CaseMarkModel",
    "ChosenAlgorithmModel",
    "CoinEntryModel",
    "CompetitionEntryModel",
    "CompetitionModel",
    "FriendLinkModel",
    "FriendModel",
    "MessageModel",
    "CompletedChallengeModel",
    "CourseModel",
    "CourseSectionModel",
    "DailyCountModel",
    "DrillResultModel",
    "EmailChangeModel",
    "EmailOutboxModel",
    "EmailVerificationTokenModel",
    "GoalModel",
    "LessonModel",
    "LookModel",
    "MediaAssetModel",
    "PasswordResetTokenModel",
    "LessonReminderModel",
    "PremiumAccountModel",
    "RefreshSessionModel",
    "ReportModel",
    "RoleModel",
    "SolveModel",
    "SolveSessionModel",
    "StandingModel",
    "UserLessonProgressModel",
    "UserModel",
    "UserProfileModel",
    "UserRoleModel",
    "UserSettingsModel",
]
