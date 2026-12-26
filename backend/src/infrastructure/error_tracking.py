"""Reports errors to Sentry, or to a service that speaks its protocol."""

import logging

import sentry_sdk
from sentry_sdk.integrations.logging import (
    LoggingIntegration,
    ignore_logger_for_events,
)
from sentry_sdk.types import Event, Hint

from src.core.config import settings


def start_error_tracking() -> None:
    """Report unhandled exceptions and the errors in the log.

    Does nothing without ``SENTRY_DSN``. The log then has to be read by hand.
    """
    dsn = settings.sentry_dsn.get_secret_value() if settings.sentry_dsn else ""
    if not dsn.strip():
        return
    # It logs that an exception was not handled, which is reported by itself.
    ignore_logger_for_events("src.core.exceptions")
    sentry_sdk.init(
        dsn=dsn,
        environment=settings.environment,
        before_send=_prepare,
        # Only errors: by default, every line of the log is sent, but as text and
        # without raising an alarm.
        integrations=[
            LoggingIntegration(
                level=None, event_level=logging.ERROR, breadcrumb_level=None
            )
        ],
        # All of this is on by default. It can hold passwords, tokens and email
        # addresses, and none of it is needed to find an error.
        data_collection={
            "user_info": False,
            "cookies": {"mode": "off"},
            "http_headers": {"request": {"mode": "off"}},
            "http_bodies": [],
            "url_query_params": {"mode": "off"},
            "database_query_data": False,
            "queues": False,
            "stack_frame_variables": False,
        },
        max_breadcrumbs=0,
        auto_session_tracking=False,
    )


def _prepare(event: Event, hint: Hint) -> Event:
    # Messages of the database name the values that it refused.
    for error in event.get("exception", {}).get("values", []):
        error["value"] = None
    record = hint.get("log_record")
    if record is not None and isinstance(record.msg, dict):
        _describe_log_entry(event, dict(record.msg))
    return event


def _describe_log_entry(event: Event, fields: dict[str, object]) -> None:
    """Group entries by their name instead of by all of their fields."""
    name = str(fields.pop("event", ""))
    # A traceback as text, which ends with the message of the exception.
    fields.pop("exception", None)
    event["logentry"] = {"message": name}
    event["extra"] = fields
    event["fingerprint"] = [name, str(fields.get("message", ""))]
