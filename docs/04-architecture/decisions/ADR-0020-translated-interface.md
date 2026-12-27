# ADR-0020: Translating the Interface with Lingui

- **Status:** Accepted
- **Date:** 2026-12-27
- **Scope:** The texts of the website and of the emails

## Context

Cubiland is written in English. Users of other languages should get the pages and the emails in their own. Which languages come first is not decided, and nobody has translated anything yet. So the texts have to be ready for a translation, and English has to stay as it is.

The lessons, the algorithms and the news are long, and they are content that changes. They would need a translation of their own in the database.

## Decision

The **interface and the emails** can be translated. Lessons, algorithms, news and the admin panel stay in English, and the settings say so.

- The website uses the library `@lingui/core` with its macros (MIT license). The English text stays in the component, and Lingui collects the texts into one file for each language, `frontend/src/locales/XX.po`.
- A text is always a whole sentence, with plural forms where it counts something. Sentences are not put together from pieces, because other languages have another order of words.
- A language is offered only when it is complete. The build fails if one of its texts is missing, and CI fails if a text was changed without its translations.
- The language is known before the page is drawn. To change it, the page is loaded again, so no component has to watch it.
- The browser decides about the language until the user chooses one. For users, the choice is a setting that counts on every device.
- The backend writes the emails. Each language has a class with all their texts (`AccountEmails`, `ReminderTexts`), so mypy finds one that is missing. For the emails about the account the header `Accept-Language` decides, because they are often sent before anyone is signed in. For reminders the setting does.

## Alternatives Considered

- **i18next:** not selected. Its texts have keys, so the components would show `timer.start` instead of what the user reads, and all texts of today would have to be moved into a file.
- **FormatJS (react-intl):** not selected. It writes the same plural forms, but every text needs more code around it, and its compiler is not made for Vite.
- **The translation of the browser:** it goes on working, but it knows no word of a cuber and changes what the timer shows.

## Consequences

**Benefits**

- To add a language, only its texts have to be translated. `frontend/README.md` describes the steps.
- The code still reads as the page does, and tests look for the same English texts.
- Dates, numbers and plural forms follow the language.

**Trade-offs**

- The start of the website grows by 33 KB (compressed), from 292 KB to 325 KB. That is Lingui and the names of the values within the texts.
- Texts have to be written with a macro. One that was forgotten stays in English, and no check finds it.
- Without a connection, the page has another language only from the second visit on, because the file of the language is not among the first that are stored. Before that it is in English.
- Languages that are written from right to left need work on the layout first.
- The privacy page and the rules are legal texts. Their translations have to be checked by somebody who knows the law.

## Related Documents

- `../../../frontend/README.md`
- `../../02-requirements/FUNCTIONAL_REQUIREMENTS.md`
- `../../02-requirements/BUSINESS_RULES.md`
- `../API_DESIGN.md`
- `../BACKEND_ARCHITECTURE.md`
