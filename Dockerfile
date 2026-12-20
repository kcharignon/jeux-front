# syntax=docker/dockerfile:1
# Image de developpement et de test. Tout le front tourne dedans : pas de Node sur la machine (ADR 0008).
# La version de Node est la meme dans `.nvmrc` et dans la CI.
ARG NODE_VERSION=26.15.1

# ---------------------------------------------------------------- dev : serveur Vite, lint, types, tests
FROM node:${NODE_VERSION}-bookworm-slim AS dev
# Les fichiers crees dans le conteneur appartiennent a l'utilisateur de la machine (pas a root).
ARG UID=1000
ARG GID=1000
RUN set -eux; \
    if [ "$GID" != "1000" ]; then groupmod -g "$GID" node; fi; \
    if [ "$UID" != "1000" ]; then usermod -u "$UID" -g "$GID" node; fi; \
    mkdir -p /app/node_modules; \
    chown -R "$UID:$GID" /app /home/node
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
USER node
EXPOSE 18173
CMD ["npm", "run", "dev"]

# ---------------------------------------------------------------- e2e : navigateurs de Playwright DANS l'image
FROM dev AS e2e
USER root
# La version de Playwright vient du `package-lock.json` : les navigateurs correspondent toujours a la bibliotheque.
COPY package.json package-lock.json /tmp/playwright/
RUN set -eux; \
    cd /tmp/playwright; \
    npm ci --ignore-scripts --no-audit; \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npx playwright install --with-deps chromium webkit firefox; \
    chmod -R a+rX /ms-playwright; \
    # Polices avec gras et italique : sans elles, system-ui retombe sur une police sans gras et les captures mentent.
    apt-get update; \
    apt-get install -y --no-install-recommends fonts-noto-core fonts-noto-ui-core; \
    printf '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><alias><family>system-ui</family><prefer><family>Noto Sans</family></prefer></alias><alias><family>sans-serif</family><prefer><family>Noto Sans</family></prefer></alias></fontconfig>' > /etc/fonts/local.conf; \
    fc-cache -f; \
    rm -rf /tmp/playwright /var/lib/apt/lists/*
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
USER node

# ---------------------------------------------------------------- construction du site (dossier dist)
FROM dev AS construction
USER root
COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --no-audit
COPY --chown=node:node . .
RUN npm run build

# ---------------------------------------------------------------- statique : serveur web minimal, sans secret ni domaine
FROM caddy:2-alpine AS statique
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=construction /app/dist /srv
EXPOSE 8080
