from src.modules.identity.domain.exceptions import InvalidPasswordError

_COMMON_PASSWORDS = {
    "123456",
    "12345678",
    "123456789",
    "123abc",
    "123qwe",
    "111111",
    "abc123",
    "admin",
    "admin123",
    "baseball",
    "dragon",
    "football",
    "iloveyou",
    "letmein",
    "login",
    "monkey",
    "mustang",
    "ninja",
    "password",
    "password1",
    "password123",
    "princess",
    "qwerty",
    "qwerty123",
    "shadow",
    "sunshine",
    "superman",
    "trustno1",
    "welcome",
}


def validate_password(password: str) -> None:
    if not isinstance(password, str):
        raise InvalidPasswordError("Password must be a string.")
    if len(password) < 8:
        raise InvalidPasswordError("Password must be at least 8 characters.")
    if len(password) > 128:
        raise InvalidPasswordError("Password must not exceed 128 characters.")
    if password.casefold() in _COMMON_PASSWORDS:
        raise InvalidPasswordError("Password is too common.")
