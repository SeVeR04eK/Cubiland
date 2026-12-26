# The major version has to match the database: pg_dump refuses a newer server.
FROM postgres:16-alpine
RUN apk add --no-cache age rclone
COPY --chmod=755 backup.sh restore.sh schedule.sh /usr/local/bin/
# The storage is described by environment variables.
ENV RCLONE_CONFIG=/dev/null
USER postgres
ENTRYPOINT []
CMD ["schedule.sh"]
