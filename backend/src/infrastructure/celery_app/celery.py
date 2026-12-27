from celery import Celery, signals
from celery.schedules import crontab

from src.core.config import settings
from src.infrastructure.error_tracking import start_error_tracking

app = Celery(
    "cubiland",
    broker=(
        settings.celery_broker_url.get_secret_value()
        if settings.celery_broker_url is not None
        else None
    ),
    include=[
        "src.infrastructure.celery_app.cleanup_tasks",
        "src.infrastructure.celery_app.community_tasks",
        "src.infrastructure.celery_app.email_tasks",
        "src.infrastructure.celery_app.media_tasks",
        "src.infrastructure.celery_app.monitoring_tasks",
        "src.infrastructure.celery_app.reminder_tasks",
        "src.infrastructure.celery_app.analytics_tasks",
    ],
)
app.conf.update(
    task_default_queue=settings.celery_task_default_queue,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    # Ack after the task finishes and requeue it if the worker dies, so a crash
    # does not drop a delivery. Running a task twice is safe because delivery
    # is guarded by the outbox lease.
    task_acks_late=True,
    task_acks_on_failure_or_timeout=False,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_publish_retry=True,
    task_publish_retry_policy={
        "max_retries": 3,
        "interval_start": 0,
        "interval_step": 0.2,
        "interval_max": 1,
    },
    broker_connection_retry_on_startup=True,
    # Keep the hard limit below the outbox delivery lease (2 min, in
    # email_delivery.py) so a killed task's lease expires and it is retried.
    task_soft_time_limit=45,
    task_time_limit=60,
    beat_schedule={
        "scan-pending-email-outbox": {
            "task": "identity.email_outbox.scan_pending",
            "schedule": 30.0,
        },
        "delete-expired-identity-data": {
            "task": "identity.cleanup.delete_expired",
            # In UTC: at night in Europe, where few people are online.
            "schedule": crontab(hour=2, minute=30),
        },
        "save-visits": {
            "task": "analytics.save_visits",
            "schedule": crontab(minute=5),
        },
        "delete-unused-media": {
            "task": "media.delete_unused",
            "schedule": crontab(minute=20),
        },
        "renew-leaderboards": {
            "task": "community.renew_leaderboards",
            "schedule": crontab(minute=35),
        },
        "delete-old-messages": {
            "task": "community.delete_old_messages",
            "schedule": crontab(hour=2, minute=45),
        },
        "send-lesson-reminders": {
            "task": "reminders.send_due",
            "schedule": crontab(minute="*/5"),
        },
        "send-heartbeat": {
            "task": "monitoring.heartbeat",
            "schedule": 300.0,
        },
    },
)


# Not at import: the API imports this module too, and reports its own errors.
@signals.celeryd_init.connect
@signals.beat_init.connect
def _track_errors(**_: object) -> None:
    start_error_tracking()
