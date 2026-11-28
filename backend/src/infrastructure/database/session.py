from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.engine import SessionFactory


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """Yield a request-scoped session without committing implicitly."""
    async with SessionFactory() as session:
        yield session
