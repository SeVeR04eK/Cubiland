"""Creates the accounts of the load test. run.sh pipes it into the API container."""

import asyncio

from sqlalchemy import text

from src.infrastructure.database.engine import engine
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher

ACCOUNTS = 150
# A user who solves ten cubes a day for a year.
SOLVES = 3650
PASSWORD = "right up right down"

STATEMENTS = """
INSERT INTO identity_users (id, email, password_hash, is_active, is_verified, created_at, updated_at)
SELECT gen_random_uuid(), 'cuber' || n || '@example.test', :password_hash, true, true, now(), now()
FROM generate_series(1, :accounts) AS n;

INSERT INTO identity_user_roles (user_id, role_id)
SELECT users.id, roles.id FROM identity_users AS users, identity_roles AS roles WHERE roles.name = 'USER';

INSERT INTO user_profile_profiles (id, user_id, username, display_name, created_at, updated_at)
SELECT gen_random_uuid(), id, split_part(email, '@', 1), split_part(email, '@', 1), now(), now()
FROM identity_users;

INSERT INTO user_profile_settings (user_id, settings_data, created_at, updated_at)
SELECT id, '{}', now(), now() FROM identity_users;

INSERT INTO solving_sessions (id, user_id, name, created_at, updated_at)
SELECT gen_random_uuid(), id, 'Session 1', now(), now() FROM identity_users;

INSERT INTO solving_solves
    (id, user_id, session_id, duration_ms, penalty, scramble, solved_at, created_at, updated_at)
SELECT gen_random_uuid(), user_id, id, 12000 + random() * 20000, 'NONE', 'R U R'' U'' F2 D L2 B',
    now() - n * interval '144 minutes', now(), now()
FROM solving_sessions, generate_series(1, :solves) AS n;
"""


async def main() -> None:
    values = {
        "password_hash": Argon2IdPasswordHasher().hash(PASSWORD).value,
        "accounts": ACCOUNTS,
        "solves": SOLVES,
    }
    async with engine.begin() as connection:
        for statement in STATEMENTS.split(";\n"):
            if statement.strip():
                used = {
                    name: value
                    for name, value in values.items()
                    if f":{name}" in statement
                }
                await connection.execute(text(statement), used)
    async with engine.connect() as connection:
        # What autovacuum does in production before long.
        await connection.execution_options(isolation_level="AUTOCOMMIT")
        await connection.execute(text("VACUUM ANALYZE"))
    await engine.dispose()


asyncio.run(main())
