"""Cross-module wiring for the download of a user's data.

Every module keeps its own part of the data. The download needs all of them, so
the queries that read them are written here, where every module is known. Each
one names its columns, so that nothing secret gets into the file by accident.

A new table that references the user needs a query here, or a reason in
``LEFT_OUT``; a test checks that.
"""

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import current_user_id
from src.infrastructure.database.session import get_session
from src.modules.algorithms.infrastructure.models import (
    AlgorithmAttemptModel,
    CaseMarkModel,
    ChosenAlgorithmModel,
)
from src.modules.community.infrastructure.models import (
    CompetitionEntryModel,
    FriendModel,
    MessageModel,
    ReportModel,
)
from src.modules.data_export.application.export_service import ExportService
from src.modules.data_export.infrastructure.repositories import (
    SectionQuery,
    SqlAlchemyUserDataRepository,
)
from src.modules.data_export.presentation.router import build_router
from src.modules.identity.infrastructure.models import (
    EmailChangeModel,
    GoogleAccountModel,
    RefreshSessionModel,
    UserModel,
)
from src.modules.learning.infrastructure.models import (
    LessonModel,
    UserLessonProgressModel,
)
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

LEFT_OUT = {
    "community_friend_links": "A key for others, which the friends page shows.",
    "community_standings": "Calculated from the solves and achievements.",
    "identity_email_outbox": "Encrypted emails, which the user has received.",
    "identity_email_verification_tokens": "Only hashes of links.",
    "identity_password_reset_tokens": "Only hashes of links.",
    "identity_user_roles": "Whether they are an administrator, which they know.",
}


def _account(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        UserModel.email, UserModel.created_at, UserModel.password_changed_at
    ).where(UserModel.id == user_id)


def _email_changes(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        EmailChangeModel.new_email,
        EmailChangeModel.created_at,
        EmailChangeModel.expires_at,
    ).where(EmailChangeModel.user_id == user_id)


def _google_accounts(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        GoogleAccountModel.email,
        GoogleAccountModel.subject.label("google_id"),
        GoogleAccountModel.connected_at,
    ).where(GoogleAccountModel.user_id == user_id)


def _sign_ins(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            RefreshSessionModel.browser,
            RefreshSessionModel.system,
            RefreshSessionModel.created_at,
            RefreshSessionModel.expires_at,
            RefreshSessionModel.revoked_at,
        )
        .where(RefreshSessionModel.user_id == user_id)
        .order_by(RefreshSessionModel.created_at, RefreshSessionModel.id)
    )


def _profile(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        UserProfileModel.username,
        UserProfileModel.display_name,
        UserProfileModel.bio,
        # Where the picture is: /api/v1/media/<id>.
        UserProfileModel.avatar_media_id.label("picture"),
        UserProfileModel.is_public,
        UserProfileModel.hidden_at,
        UserProfileModel.created_at,
        UserProfileModel.updated_at,
    ).where(UserProfileModel.user_id == user_id)


def _settings(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        UserSettingsModel.settings_data.label("settings"),
        UserSettingsModel.updated_at,
    ).where(UserSettingsModel.user_id == user_id)


def _lessons(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            LessonModel.title.label("lesson"),
            UserLessonProgressModel.status,
            UserLessonProgressModel.created_at.label("started_at"),
            UserLessonProgressModel.completed_at,
        )
        .join(LessonModel, LessonModel.id == UserLessonProgressModel.lesson_id)
        .where(UserLessonProgressModel.user_id == user_id)
        .order_by(UserLessonProgressModel.created_at, UserLessonProgressModel.id)
    )


def _solve_sessions(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            SolveSessionModel.id,
            SolveSessionModel.name,
            SolveSessionModel.folder,
            SolveSessionModel.puzzle,
            SolveSessionModel.created_at,
        )
        .where(SolveSessionModel.user_id == user_id)
        .order_by(SolveSessionModel.created_at, SolveSessionModel.id)
    )


def _solves(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            SolveModel.session_id,
            SolveModel.duration_ms,
            SolveModel.step_ends_ms,
            SolveModel.penalty,
            SolveModel.scramble,
            SolveModel.note,
            SolveModel.reconstruction,
            SolveModel.solved_at,
        )
        .where(SolveModel.user_id == user_id)
        .order_by(SolveModel.solved_at, SolveModel.id)
    )


def _algorithm_attempts(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            AlgorithmAttemptModel.case_id,
            AlgorithmAttemptModel.duration_ms,
            AlgorithmAttemptModel.performed_at,
        )
        .where(AlgorithmAttemptModel.user_id == user_id)
        .order_by(AlgorithmAttemptModel.performed_at, AlgorithmAttemptModel.id)
    )


def _algorithm_marks(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(CaseMarkModel.case_id, CaseMarkModel.mark, CaseMarkModel.marked_at)
        .where(CaseMarkModel.user_id == user_id)
        .order_by(CaseMarkModel.case_id)
    )


def _chosen_algorithms(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            ChosenAlgorithmModel.case_id,
            ChosenAlgorithmModel.moves,
            ChosenAlgorithmModel.chosen_at,
        )
        .where(ChosenAlgorithmModel.user_id == user_id)
        .order_by(ChosenAlgorithmModel.case_id)
    )


def _drill_results(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            DrillResultModel.drill,
            DrillResultModel.case_id,
            DrillResultModel.attempt_count,
            DrillResultModel.success_count,
            DrillResultModel.average_ms,
            DrillResultModel.finished_at,
        )
        .where(DrillResultModel.user_id == user_id)
        .order_by(DrillResultModel.finished_at, DrillResultModel.id)
    )


def _achievements(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(AchievementAwardModel.achievement, AchievementAwardModel.earned_at)
        .where(AchievementAwardModel.user_id == user_id)
        .order_by(AchievementAwardModel.earned_at, AchievementAwardModel.achievement)
    )


def _goals(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(GoalModel.kind, GoalModel.target, GoalModel.set_at)
        .where(GoalModel.user_id == user_id)
        .order_by(GoalModel.kind)
    )


def _challenges(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            CompletedChallengeModel.week,
            CompletedChallengeModel.kind,
            CompletedChallengeModel.completed_at,
        )
        .where(CompletedChallengeModel.user_id == user_id)
        .order_by(CompletedChallengeModel.week, CompletedChallengeModel.kind)
    )


def _competitions(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            CompetitionEntryModel.week,
            CompetitionEntryModel.durations_ms,
            CompetitionEntryModel.penalties,
            CompetitionEntryModel.average_ms,
            CompetitionEntryModel.finished_at,
        )
        .where(CompetitionEntryModel.user_id == user_id)
        .order_by(CompetitionEntryModel.week)
    )


def _coins(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            CoinEntryModel.source,
            CoinEntryModel.reference,
            CoinEntryModel.amount,
            CoinEntryModel.happened_at,
        )
        .where(CoinEntryModel.user_id == user_id)
        .order_by(CoinEntryModel.happened_at, CoinEntryModel.reference)
    )


def _look(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(LookModel.digits, LookModel.mat, LookModel.stickers).where(
        LookModel.user_id == user_id
    )


def _friends(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(UserProfileModel.username, FriendModel.created_at)
        .join(UserProfileModel, UserProfileModel.user_id == FriendModel.friend_id)
        .where(FriendModel.user_id == user_id)
        .order_by(FriendModel.created_at, FriendModel.friend_id)
    )


def _messages(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(MessageModel.room, MessageModel.text, MessageModel.created_at)
        .where(MessageModel.author_id == user_id)
        .order_by(MessageModel.created_at, MessageModel.id)
    )


def _reports(user_id: UUID) -> Select[*tuple[object, ...]]:
    return (
        select(
            UserProfileModel.username.label("about"),
            ReportModel.message_text.label("message"),
            ReportModel.text,
            ReportModel.created_at,
        )
        .join(UserProfileModel, UserProfileModel.user_id == ReportModel.reported_id)
        .where(ReportModel.reporter_id == user_id)
        .order_by(ReportModel.created_at, ReportModel.id)
    )


def _premium(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        PremiumAccountModel.customer_id,
        PremiumAccountModel.plan,
        PremiumAccountModel.started_at,
        PremiumAccountModel.period_ends_at,
        PremiumAccountModel.is_cancelled,
    ).where(PremiumAccountModel.user_id == user_id)


def _lesson_reminder(user_id: UUID) -> Select[*tuple[object, ...]]:
    return select(
        LessonReminderModel.weekdays,
        LessonReminderModel.time,
        LessonReminderModel.time_zone,
        LessonReminderModel.last_sent_at,
    ).where(LessonReminderModel.user_id == user_id)


SECTIONS: dict[str, SectionQuery] = {
    "account": _account,
    "email_changes": _email_changes,
    "google_accounts": _google_accounts,
    "sign_ins": _sign_ins,
    "profile": _profile,
    "settings": _settings,
    "lessons": _lessons,
    "solve_sessions": _solve_sessions,
    "solves": _solves,
    "algorithm_attempts": _algorithm_attempts,
    "algorithm_marks": _algorithm_marks,
    "chosen_algorithms": _chosen_algorithms,
    "drill_results": _drill_results,
    "achievements": _achievements,
    "goals": _goals,
    "challenges": _challenges,
    "competitions": _competitions,
    "coins": _coins,
    "look": _look,
    "premium": _premium,
    "lesson_reminder": _lesson_reminder,
    "friends": _friends,
    "messages": _messages,
    "reports": _reports,
}


async def get_export_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ExportService:
    return ExportService(
        SqlAlchemyUserDataRepository(session, SECTIONS), lambda: datetime.now(UTC)
    )


def build_data_export_router() -> APIRouter:
    return build_router(current_user_id, get_export_service)
