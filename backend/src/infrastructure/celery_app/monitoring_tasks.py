import httpx

from src.core.config import settings
from src.infrastructure.celery_app.celery import app


@app.task(name="monitoring.heartbeat")
def send_heartbeat() -> None:
    """Beat task: call ``HEARTBEAT_URL`` every five minutes.

    The service behind the address raises the alarm when the call does not come:
    then Beat, RabbitMQ or the worker is down, which no request to the API shows.
    """
    if settings.heartbeat_url is None or not settings.heartbeat_url.get_secret_value():
        return
    httpx.get(settings.heartbeat_url.get_secret_value(), timeout=10).raise_for_status()
