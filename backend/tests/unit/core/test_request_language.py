import pytest
from starlette.requests import Request

from src.core.request_language import request_language
from src.shared.language import Language


def _request(accept_language: str | None) -> Request:
    headers = (
        [(b"accept-language", accept_language.encode())] if accept_language else []
    )
    return Request({"type": "http", "headers": headers})


@pytest.mark.parametrize("language", Language)
@pytest.mark.parametrize("header", ["{}", "{}-AT", "xx, {};q=0.9"])
def test_the_app_and_browsers_name_their_language(
    header: str, language: Language
) -> None:
    assert request_language(_request(header.format(language))) is language


@pytest.mark.parametrize("header", [None, "", "xx", "*", ";q=1,,"])
def test_other_languages_get_english(header: str | None) -> None:
    assert request_language(_request(header)) is Language.ENGLISH
