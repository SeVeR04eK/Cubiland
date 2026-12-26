#!/bin/sh
# Runs when the container starts. Certbot renews the certificate in a container
# of its own, and Nginx reads it only when it starts or reloads.
set -e

while sleep 12h; do
    # The next try may work, for example when the certificate is there again.
    nginx -s reload || echo "Nginx keeps the certificate that it has." >&2
done &
