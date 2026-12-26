from src.infrastructure.redis import get_redis_client
from src.modules.analytics.application.visit_service import VisitService
from src.modules.analytics.infrastructure.visit_counter import RedisVisitCounter


def get_visit_service() -> VisitService | None:
    """Return None where Redis is not configured, such as in development."""
    redis = get_redis_client()
    return VisitService(RedisVisitCounter(redis)) if redis is not None else None
