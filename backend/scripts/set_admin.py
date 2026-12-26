#!/usr/bin/env python
"""Make a user an administrator, or take the role away again.

usage: python scripts/set_admin.py EMAIL_OR_USERNAME [--remove]

The admin panel has no way to do this on purpose: only someone who can already run
commands on the server decides who may use it.
"""

import argparse
import asyncio
import sys
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.core.paths import PROJECT_ROOT


async def set_admin(identifier: str, *, remove: bool) -> int:
    from src.composition.identity import build_identity_unit_of_work
    from src.infrastructure.database.engine import SessionFactory, engine
    from src.modules.identity.application.role_service import RoleService
    from src.modules.identity.domain.exceptions import UserNotFoundError

    try:
        async with SessionFactory() as session:
            roles = RoleService(build_identity_unit_of_work(session))
            has_changed = await roles.set_admin(identifier, is_admin=not remove)
    except UserNotFoundError:
        print("There is no account with this email or username.", file=sys.stderr)
        return 1
    finally:
        await engine.dispose()

    state = "is not an administrator" if remove else "is an administrator"
    print(f"The user {state}{' now' if has_changed else ' already'}.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("identifier", metavar="EMAIL_OR_USERNAME")
    parser.add_argument("--remove", action="store_true", help="take the role away")
    options = parser.parse_args()
    load_dotenv(PROJECT_ROOT / ".env")
    return asyncio.run(set_admin(options.identifier, remove=options.remove))


if __name__ == "__main__":
    raise SystemExit(main())
