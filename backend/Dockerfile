FROM python:3.14-slim

WORKDIR /app

RUN pip install --no-cache-dir poetry==2.5.2

COPY pyproject.toml poetry.lock ./

ENV VIRTUAL_ENV=/opt/venv
ENV PATH="${VIRTUAL_ENV}/bin:${PATH}"

RUN python -m venv "${VIRTUAL_ENV}" \
    && poetry config virtualenvs.create false \
    && poetry install --only main --no-interaction --no-ansi --no-root

# Run the API and Celery processes as an unprivileged user. /celery holds the
# Celery Beat schedule volume and must be writable by that user. On Linux hosts
# whose bind-mounted checkout has another owner, run commands that write to it
# with `docker compose exec --user "$(id -u):$(id -g)" ...` (see
# docs/05-development-environment/DEVELOPMENT_SETUP.md).
RUN useradd --create-home --uid 1000 cubiland \
    && mkdir -p /celery \
    && chown cubiland:cubiland /app /celery

COPY --chown=cubiland:cubiland . .

USER cubiland

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
