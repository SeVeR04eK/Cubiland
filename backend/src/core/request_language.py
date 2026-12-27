from fastapi import Request

from src.shared.language import Language


def request_language(request: Request) -> Language:
    """Return the language of the page that sent the request.

    The app names its language alone. Other clients may list several, usually the
    best one first, so their weights are not read.
    """
    wanted = request.headers.get("accept-language", "")
    for tag in wanted.split(","):
        code = tag.partition(";")[0].strip().partition("-")[0].lower()
        if code in Language:
            return Language(code)
    return Language.ENGLISH
