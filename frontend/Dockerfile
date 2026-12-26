# syntax=docker/dockerfile:1

# Build stage: install locked dependencies and produce the static bundle.
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Embedded into the bundle at build time; must not contain secrets.
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
# Shown on the page about privacy.
ARG VITE_OPERATOR_NAME
ENV VITE_OPERATOR_NAME=${VITE_OPERATOR_NAME}
ARG VITE_CONTACT_EMAIL
ENV VITE_CONTACT_EMAIL=${VITE_CONTACT_EMAIL}
# Address of the site, for the sitemap and the previews of links.
ARG SITE_URL=http://localhost:8080
ENV SITE_URL=${SITE_URL}
RUN npm run build

# Runtime stage: serve the bundle with Nginx as a non-root user.
FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY nginx/app.conf /etc/nginx/app.conf
# Owned by Nginx, because in production it writes its own default.conf there.
COPY --chown=nginx:nginx nginx/00-log-format.conf nginx/default.conf /etc/nginx/conf.d/
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
