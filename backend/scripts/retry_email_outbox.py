#!/usr/bin/env python
"""Retry queued verification emails without exposing outbox payloads."""

import asyncio
import sys
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.core.paths import PROJECT_ROOT


async def main() -> int:
    load_dotenv(PROJECT_ROOT / ".env")

    from src.infrastructure.database.engine import SessionFactory, engine
    from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
    from src.modules.identity.application.exceptions import EmailDeliveryError
    from src.modules.identity.infrastructure.email_provider import build_email_provider
    from src.modules.identity.infrastructure.runtime import SystemClock
    from src.modules.identity.infrastructure.unit_of_work import (
        SqlAlchemyIdentityUnitOfWork,
    )
    from src.modules.user_profiles.infrastructure.repositories import (
        SqlAlchemyUserProfileRepository,
    )

    try:
        async with SessionFactory() as session:
            unit_of_work = SqlAlchemyIdentityUnitOfWork(
                session,
                SqlAlchemyUserProfileRepository(session),
            )
            dispatcher = EmailOutboxDispatcher(
                unit_of_work,
                build_email_provider(),
                SystemClock(),
            )
            delivered = await dispatcher.deliver_pending()
        print(f"Delivered {delivered} queued email(s).")
        return 0
    except EmailDeliveryError:
        print(
            "Email delivery failed; retryable messages are scheduled and permanent failures are marked.",
            file=sys.stderr,
        )
        return 1
    finally:
        await engine.dispose()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
