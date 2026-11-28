#!/usr/bin/env python
"""CLI command to provision the test database.

This script creates the cubiland_test database if it doesn't exist.
It is idempotent and safe to run multiple times.

Usage:
    poetry run python scripts/provision_database.py
"""

import asyncio
import os
import sys

from dotenv import load_dotenv

# Add backend root to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.core.database_url import validate_test_database_url
from src.core.paths import PROJECT_ROOT
from src.infrastructure.database.provision import (
    DatabaseProvisionError,
    get_test_database_admin_url,
    provision_test_database,
)


async def main() -> None:
    """Provision the test database."""
    # Load environment variables
    load_dotenv(PROJECT_ROOT / ".env")

    # Get database URLs from environment
    test_database_url = os.environ.get("TEST_DATABASE_URL")
    database_url = os.environ.get("DATABASE_URL")

    if not test_database_url:
        print(
            "ERROR: TEST_DATABASE_URL environment variable is not set.", file=sys.stderr
        )
        print("Please set TEST_DATABASE_URL in your .env file.", file=sys.stderr)
        sys.exit(1)

    if not database_url:
        print("ERROR: DATABASE_URL environment variable is not set.", file=sys.stderr)
        sys.exit(1)

    try:
        parsed_url = validate_test_database_url(test_database_url, database_url)
    except ValueError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)

    print(f"Provisioning test database: {parsed_url.database}")

    try:
        admin_url = get_test_database_admin_url(test_database_url)
    except DatabaseProvisionError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)

    try:
        created = await provision_test_database(admin_url, "cubiland_test")
    except DatabaseProvisionError as e:
        print(f"ERROR: Failed to provision test database: {e}", file=sys.stderr)
        sys.exit(1)

    if created:
        print("Test database 'cubiland_test' created successfully.")
    else:
        print("Test database 'cubiland_test' already exists.")


if __name__ == "__main__":
    asyncio.run(main())
