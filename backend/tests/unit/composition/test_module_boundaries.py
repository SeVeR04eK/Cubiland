"""Static checks that module dependencies point in the intended direction.

Identity must not depend on User Profiles at all; User Profiles may use
Identity's ``UserId`` and the ``AccountProfiles`` port it implements. Only the
composition root (``src.composition``) may know both sides.
"""

import ast
from pathlib import Path

import pytest

from src.core.paths import BACKEND_ROOT

MODULES = BACKEND_ROOT / "src" / "modules"

# What User Profiles may import from Identity: the owner id and the port it
# implements (with the errors that port promises). Nothing from infrastructure
# or presentation.
ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES = {
    "src.modules.identity.domain.value_objects.user_id",
    "src.modules.identity.application.account_profiles",
    "src.modules.identity.application.exceptions",
}


def _imported_modules(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    imported: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            imported.add(node.module)
            # ``from src.modules import user_profiles`` imports a module too.
            imported.update(f"{node.module}.{alias.name}" for alias in node.names)
    return imported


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
    offending = {
        name
        for name in _imported_modules(path)
        if name == "src.modules.user_profiles"
        or name.startswith("src.modules.user_profiles.")
    }

    assert offending == set()


@pytest.mark.parametrize(
    "path",
    _python_files("user_profiles"),
    ids=lambda path: str(path.relative_to(MODULES)),
)
def test_user_profiles_imports_only_identity_contracts(path: Path) -> None:
    identity_imports = {
        name
        for name in _imported_modules(path)
        if name.startswith("src.modules.identity.")
    }
    # ``from package import Name`` also records ``package.Name``; only the
    # module part has to be on the allow-list.
    disallowed = {
        name
        for name in identity_imports
        if not any(
            name == allowed or name.startswith(f"{allowed}.")
            for allowed in ALLOWED_IDENTITY_IMPORTS_IN_USER_PROFILES
        )
    }

    assert disallowed == set()


def test_user_profiles_domain_uses_only_identity_user_id() -> None:
    for path in sorted((MODULES / "user_profiles" / "domain").rglob("*.py")):
        identity_imports = {
            name
            for name in _imported_modules(path)
            if name.startswith("src.modules.identity.")
        }
        assert identity_imports <= {
            "src.modules.identity.domain.value_objects.user_id",
            "src.modules.identity.domain.value_objects.user_id.UserId",
        }, path


# Classes whose construction *is* the Identity <-> User Profiles wiring. Only
# the composition root may build them; a second construction site in
# production code would be an independent copy of the wiring that can drift
# (for example, a profiles adapter bound to a different session).
WIRING_CLASSES = {"SqlAlchemyIdentityUnitOfWork", "UserProfilesAccountProfiles"}
PRODUCTION_ROOTS = ("src", "scripts", "alembic")
COMPOSITION_ROOT = BACKEND_ROOT / "src" / "composition"


def _constructed_names(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    names: set[str] = set()
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        if isinstance(node.func, ast.Name):
            names.add(node.func.id)
        elif isinstance(node.func, ast.Attribute):
            names.add(node.func.attr)
    return names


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
