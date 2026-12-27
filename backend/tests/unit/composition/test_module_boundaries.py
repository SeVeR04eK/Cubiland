"""Static checks that module dependencies point in the intended direction.

Identity must not depend on User Profiles at all; User Profiles may use only
the ``AccountProfiles`` port it implements (with the port's errors). Both take
``UserId`` from the shared kernel (``src.shared``), which must not import any
module. Content Management may use only Learning's domain, Statistics only
Solving's domain, Progression only the domains it takes achievements from, the
Shop only Progression's domain, and Learning, Solving, Practice, Algorithms,
Media and Premium no other module. Only the composition root (``src.composition``) may know both
sides.

These checks read source code with ``ast`` and guard against accidental
regressions. They resolve relative imports and import aliases, but they do not
try to defeat deliberate evasion (``importlib``, ``getattr`` and the like).
"""

import ast
import re
from pathlib import Path

import pytest

from src.core.paths import BACKEND_ROOT

MODULES = BACKEND_ROOT / "src" / "modules"

# What User Profiles may import from Identity: the port it implements and the
# errors that port promises. Nothing from Identity's domain, infrastructure or
# presentation; the account id it needs comes from the shared kernel.
ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES = {
    "src.modules.identity.application.account_profiles",
    "src.modules.identity.application.exceptions",
}
SHARED = BACKEND_ROOT / "src" / "shared"

# Classes whose construction *is* the Identity <-> User Profiles wiring. Only
# the composition root may build them; a second construction site in
# production code would be an independent copy of the wiring that can drift
# (for example, a profiles adapter bound to a different session).
WIRING_CLASSES = {"SqlAlchemyIdentityUnitOfWork", "UserProfilesAccountProfiles"}
PRODUCTION_ROOTS = ("src", "scripts", "alembic")
COMPOSITION_ROOT = BACKEND_ROOT / "src" / "composition"


def _parse(path: Path, source: str | None) -> ast.Module:
    text = path.read_text(encoding="utf-8") if source is None else source
    return ast.parse(text, filename=str(path))


def _package_of(path: Path) -> list[str]:
    """Dotted package (as parts) that relative imports in ``path`` start from."""
    parts = list(path.relative_to(BACKEND_ROOT).with_suffix("").parts)
    # "." is the directory holding the file in both cases: for a plain module
    # that is its containing package, for an __init__.py the package itself.
    return parts[:-1]


def _resolve_import_from(node: ast.ImportFrom, path: Path) -> str | None:
    if node.level == 0:
        return node.module
    package = _package_of(path)
    # Each dot after the first climbs one package up.
    keep = len(package) - (node.level - 1)
    if keep <= 0:
        # Climbs above the top-level package; Python rejects this at import.
        return None
    base = package[:keep]
    return ".".join([*base, node.module] if node.module else base)


def _imported_modules(path: Path, source: str | None = None) -> set[str]:
    """Absolute dotted names imported by a file, relative imports resolved."""
    imported: set[str] = set()
    for node in ast.walk(_parse(path, source)):
        if isinstance(node, ast.Import):
            imported.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            module = _resolve_import_from(node, path)
            if module is None:
                continue
            imported.add(module)
            # ``from src.modules import user_profiles`` imports a module too.
            imported.update(f"{module}.{alias.name}" for alias in node.names)
    return imported


def _user_profiles_imports(names: set[str]) -> set[str]:
    return {
        name
        for name in names
        if name == "src.modules.user_profiles"
        or name.startswith("src.modules.user_profiles.")
    }


def _disallowed_identity_imports(names: set[str], allowed: set[str]) -> set[str]:
    # ``from package import Name`` also records ``package.Name``; only the
    # module part has to be on the allow-list.
    return {
        name
        for name in names
        if (name == "src.modules.identity" or name.startswith("src.modules.identity."))
        and not any(name == item or name.startswith(f"{item}.") for item in allowed)
    }


def _referenced_name(node: ast.expr, aliases: dict[str, str]) -> str | None:
    if isinstance(node, ast.Name):
        return aliases.get(node.id, node.id)
    if isinstance(node, ast.Attribute):
        # ``module.Class(...)``: the attribute is the class's own name.
        return node.attr
    return None


def _constructed_names(path: Path, source: str | None = None) -> set[str]:
    """Original names of everything called in a file, aliases resolved."""
    tree = _parse(path, source)
    # Local name -> original name, from ``import ... as`` and from plain
    # ``factory = Class`` assignments, so a renamed class is still recognised.
    aliases: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            for alias in node.names:
                aliases[alias.asname or alias.name] = alias.name
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            original = _referenced_name(node.value, aliases)
            if original is not None:
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        aliases[target.id] = original

    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            called = _referenced_name(node.func, aliases)
            if called is not None:
                names.add(called)
    return names


def _python_files(module: str) -> list[Path]:
    files = sorted((MODULES / module).rglob("*.py"))
    assert files, f"no sources found for module {module!r}"
    return files


@pytest.mark.parametrize(
    "path",
    _python_files("identity"),
    ids=lambda path: str(path.relative_to(MODULES)),
)
def test_identity_does_not_import_user_profiles(path: Path) -> None:
    assert _user_profiles_imports(_imported_modules(path)) == set()


@pytest.mark.parametrize(
    "path",
    _python_files("user_profiles"),
    ids=lambda path: str(path.relative_to(MODULES)),
)
def test_user_profiles_imports_only_identity_contracts(path: Path) -> None:
    disallowed = _disallowed_identity_imports(
        _imported_modules(path),
        ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES,
    )

    assert disallowed == set()


def test_user_profiles_domain_does_not_import_identity() -> None:
    for path in sorted((MODULES / "user_profiles" / "domain").rglob("*.py")):
        disallowed = _disallowed_identity_imports(_imported_modules(path), set())
        assert disallowed == set(), path


def _module_or_composition_imports(names: set[str]) -> set[str]:
    return {
        name
        for name in names
        if any(
            name == package or name.startswith(f"{package}.")
            for package in ("src.modules", "src.composition")
        )
    }


@pytest.mark.parametrize(
    "path",
    sorted(SHARED.rglob("*.py")),
    ids=lambda path: str(path.relative_to(SHARED)),
)
def test_shared_kernel_imports_no_module_or_wiring(path: Path) -> None:
    # Modules import the shared kernel; an import back into a module would
    # make that module a hidden dependency of every other one.
    assert _module_or_composition_imports(_imported_modules(path)) == set()


@pytest.mark.parametrize(
    "module",
    [
        "algorithms",
        "analytics",
        "community",
        "content_management",
        "learning",
        "media",
        "news",
        "practice",
        "premium",
        "progression",
        "reminders",
        "shop",
        "solving",
        "statistics",
    ],
)
def test_modules_use_only_allowed_modules(module: str) -> None:
    # Content Management writes course content through Learning's domain; the
    # composition root supplies the repository. Learning knows nothing of it,
    # and Solving gets the caller's identity from the composition root. Statistics
    # reads solves through the SolveResultRepository of Solving's domain.
    allowed = {f"src.modules.{module}"}
    if module == "content_management":
        allowed.add("src.modules.learning.domain")
    if module == "community":
        allowed |= {
            f"src.modules.{source}.domain"
            for source in ("progression", "solving", "statistics", "user_profiles")
        }
    if module == "statistics":
        allowed.add("src.modules.solving.domain")
    if module == "progression":
        # Achievements follow from what these modules have stored.
        allowed |= {
            f"src.modules.{source}.domain"
            for source in ("algorithms", "learning", "practice", "solving")
        }
    if module == "shop":
        # Which achievements bring coins, and how many.
        allowed.add("src.modules.progression.domain")

    for path in _python_files(module):
        foreign = {
            name
            for name in _module_or_composition_imports(_imported_modules(path))
            if not any(name == item or name.startswith(f"{item}.") for item in allowed)
        }
        assert foreign == set(), path


@pytest.mark.parametrize(
    "path",
    sorted(MODULES.glob("*/application/**/*.py")),
    ids=lambda path: str(path.relative_to(MODULES)),
)
def test_application_code_imports_no_infrastructure(path: Path) -> None:
    forbidden = re.compile(
        r"(fastapi|sqlalchemy|redis|celery|src\.infrastructure|src\.core\.config"
        r"|src\.modules\.\w+\.(infrastructure|presentation))(\.|$)"
    )

    assert [name for name in _imported_modules(path) if forbidden.match(name)] == []


@pytest.mark.parametrize(
    "path",
    [*sorted(MODULES.glob("*/domain/**/*.py")), *sorted(SHARED.rglob("*.py"))],
    ids=lambda path: str(path.relative_to(BACKEND_ROOT / "src")),
)
def test_domain_code_imports_no_framework(path: Path) -> None:
    frameworks = {"boto3", "fastapi", "PIL", "pydantic", "sqlalchemy"}
    frameworks |= {"starlette", "yaml"}
    used = {name.partition(".")[0] for name in _imported_modules(path)}

    assert used & frameworks == set()


def test_only_the_composition_root_constructs_cross_module_wiring() -> None:
    offenders = []
    for root in PRODUCTION_ROOTS:
        for path in sorted((BACKEND_ROOT / root).rglob("*.py")):
            if path.is_relative_to(COMPOSITION_ROOT):
                continue
            constructed = _constructed_names(path) & WIRING_CLASSES
            if constructed:
                relative = path.relative_to(BACKEND_ROOT)
                offenders.append(f"{relative}: {sorted(constructed)}")

    assert offenders == []


def test_composition_root_constructs_the_wiring() -> None:
    # Guards the test above against passing vacuously after a rename.
    constructed = _constructed_names(COMPOSITION_ROOT / "identity.py")

    assert WIRING_CLASSES <= constructed


# The checks above pass on today's code; the cases below prove they would
# also fail on the import and construction forms they are meant to catch.

IDENTITY_MODULE = MODULES / "identity" / "application" / "auth_service.py"
IDENTITY_PACKAGE_INIT = MODULES / "identity" / "application" / "__init__.py"
PROFILES_MODULE = MODULES / "user_profiles" / "application" / "account_profiles.py"
PROFILES_DOMAIN_MODULE = MODULES / "user_profiles" / "domain" / "entities" / "x.py"


@pytest.mark.parametrize(
    ("path", "source"),
    [
        (IDENTITY_MODULE, "from src.modules.user_profiles.domain import Username\n"),
        (IDENTITY_MODULE, "import src.modules.user_profiles.domain\n"),
        (IDENTITY_MODULE, "from src.modules import user_profiles\n"),
        (IDENTITY_MODULE, "from ...user_profiles.domain import Username\n"),
        (IDENTITY_MODULE, "from ... import user_profiles\n"),
        (IDENTITY_PACKAGE_INIT, "from ...user_profiles import domain\n"),
        (
            IDENTITY_MODULE,
            "def lazy():\n    from ...user_profiles.domain import Username\n",
        ),
    ],
)
def test_identity_boundary_detects_user_profiles_imports(
    path: Path, source: str
) -> None:
    assert _user_profiles_imports(_imported_modules(path, source)) != set()


@pytest.mark.parametrize(
    ("path", "source", "expected"),
    [
        (
            IDENTITY_MODULE,
            "from . import contracts\n",
            "src.modules.identity.application",
        ),
        (
            IDENTITY_MODULE,
            "from .contracts import X\n",
            "src.modules.identity.application.contracts",
        ),
        (IDENTITY_MODULE, "from ..domain import User\n", "src.modules.identity.domain"),
        (
            IDENTITY_PACKAGE_INIT,
            "from . import contracts\n",
            "src.modules.identity.application",
        ),
        (IDENTITY_PACKAGE_INIT, "from .. import domain\n", "src.modules.identity"),
    ],
)
def test_relative_imports_resolve_against_the_files_package(
    path: Path, source: str, expected: str
) -> None:
    assert expected in _imported_modules(path, source)


@pytest.mark.parametrize(
    "source",
    [
        "from src.modules.identity.infrastructure.repositories import X\n",
        "from ....identity.infrastructure.repositories import X\n",
        "from ....identity import presentation\n",
        # Identity's domain, too: the account id now comes from src.shared.
        "from src.modules.identity.domain import Email\n",
        "from ....identity.domain.value_objects import Role\n",
    ],
)
def test_user_profiles_boundary_detects_disallowed_identity_imports(
    source: str,
) -> None:
    disallowed = _disallowed_identity_imports(
        _imported_modules(PROFILES_DOMAIN_MODULE, source),
        ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES,
    )

    assert disallowed != set()


@pytest.mark.parametrize(
    "source",
    [
        "from src.modules.identity.domain import Email\n",
        "import src.modules.user_profiles\n",
        "from src.composition.identity import build_identity_unit_of_work\n",
        "from ...modules import identity\n",
        "from ... import composition\n",
    ],
)
def test_shared_kernel_boundary_detects_module_imports(source: str) -> None:
    path = SHARED / "domain" / "user_id.py"

    assert _module_or_composition_imports(_imported_modules(path, source)) != set()


def test_user_profiles_boundary_accepts_allowed_relative_import() -> None:
    source = "from ...identity.application.exceptions import UsernameUnavailableError\n"

    disallowed = _disallowed_identity_imports(
        _imported_modules(PROFILES_MODULE, source),
        ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES,
    )

    assert disallowed == set()


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        (
            "from src.modules.identity.infrastructure.unit_of_work import (\n"
            "    SqlAlchemyIdentityUnitOfWork as UoW,\n"
            ")\n"
            "UoW(session, profiles)\n",
            "SqlAlchemyIdentityUnitOfWork",
        ),
        (
            "from src.modules.user_profiles.application.account_profiles import (\n"
            "    UserProfilesAccountProfiles as Adapter,\n"
            ")\n"
            "Adapter(repository)\n",
            "UserProfilesAccountProfiles",
        ),
        (
            "from ..modules.identity.infrastructure.unit_of_work import (\n"
            "    SqlAlchemyIdentityUnitOfWork as UoW,\n"
            ")\n"
            "def build(session, profiles):\n"
            "    return UoW(session, profiles)\n",
            "SqlAlchemyIdentityUnitOfWork",
        ),
        (
            "import src.modules.identity.infrastructure.unit_of_work as uow\n"
            "uow.SqlAlchemyIdentityUnitOfWork(session, profiles)\n",
            "SqlAlchemyIdentityUnitOfWork",
        ),
        (
            "from src.modules.user_profiles.application.account_profiles import (\n"
            "    UserProfilesAccountProfiles,\n"
            ")\n"
            "factory = UserProfilesAccountProfiles\n"
            "factory(repository)\n",
            "UserProfilesAccountProfiles",
        ),
    ],
)
def test_construction_guard_resolves_aliases(source: str, expected: str) -> None:
    path = BACKEND_ROOT / "src" / "infrastructure" / "example.py"

    assert expected in _constructed_names(path, source) & WIRING_CLASSES
