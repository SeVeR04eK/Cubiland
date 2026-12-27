from enum import StrEnum


class Language(StrEnum):
    """A language that Cubiland writes its emails in.

    The app has the same languages, in ``frontend/src/shared/i18n/languages.ts``.
    """

    ENGLISH = "en"
