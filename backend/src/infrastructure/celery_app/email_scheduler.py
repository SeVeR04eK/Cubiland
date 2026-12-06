from uuid import UUID

from src.core.config import settings
from src.infrastructure.celery_app.celery import app
from src.modules.identity.application.email_outbox import EmailDeliveryScheduler


class CeleryEmailDeliveryScheduler(EmailDeliveryScheduler):
    def schedule(self, message_id: UUID) -> None:
        app.send_task(
            "identity.email_outbox.deliver",
            args=[str(message_id)],
            queue=settings.celery_task_default_queue,
        )
