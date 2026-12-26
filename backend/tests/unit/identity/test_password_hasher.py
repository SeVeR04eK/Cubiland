from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher


def test_real_argon2_outdated_hash_is_detected_and_replaced() -> None:
    password = "long passphrase"
    outdated = Argon2IdPasswordHasher.__new__(Argon2IdPasswordHasher)
    from argon2 import PasswordHasher as Argon2PasswordHasher
    from argon2.low_level import Type

    outdated._hasher = Argon2PasswordHasher(
        time_cost=1,
        memory_cost=1024,
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )
    old_hash = PasswordHash(outdated._hasher.hash(password))

    current = Argon2IdPasswordHasher()
    assert outdated.verify(password, old_hash) is True
    assert current.needs_rehash(old_hash) is True

    replacement = current.hash(password)
    assert replacement.value != old_hash.value
    assert current.verify(password, replacement) is True
    assert current.needs_rehash(replacement) is False


def test_real_argon2_failed_login_does_not_need_rehash_trigger_from_auth_service() -> (
    None
):
    password = "long passphrase"
    wrong_password = "wrong passphrase"
    hasher = Argon2IdPasswordHasher()
    old_hash = hasher.hash(password)

    assert hasher.verify(wrong_password, old_hash) is False
