# Interface unique du projet (ADR 0008) : tout tourne dans Docker, rien sur la machine.
# Prerequis : `docker compose` et `make`. `make help` liste les commandes.

SHELL := /bin/bash
.DEFAULT_GOAL := help

# Les fichiers crees dans les conteneurs appartiennent a l'utilisateur de la machine.
export DOCKER_UID ?= $(shell id -u)
export DOCKER_GID ?= $(shell id -g)

COMPOSE := docker compose
# En CI (variable CI definie) il n'y a pas de terminal : `-T`.
RUN     := $(COMPOSE) run --rm --no-deps $(if $(CI),-T,)
FRONT   := $(RUN) front
E2E     := $(COMPOSE) --profile outils run --rm --no-deps $(if $(CI),-T,) e2e

# Valeurs par defaut de .env (une variable deja definie dans l'environnement ou en ligne de commande l'emporte, comme pour compose).
FRONT_PORT ?= $(shell sed -n 's/^FRONT_PORT=//p' .env)

.PHONY: help build install start start-mock stop restart sh logs ps lint format typecheck test check quality audit e2e e2e-visual e2e-reel e2e-reel-captures api-update api-verify dessin-vecteurs

help: ## Liste les commandes
	@grep -hE '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

# --------------------------------------------------------------------- environnement

build: ## Construit l'image de developpement
	$(COMPOSE) build front

install: build ## Premiere installation : image et dependances (puis `make start`)
	$(FRONT) npm ci --no-audit

start: ## Demarre le front (voir l'adresse dans le README), sur le back de BACK_URL
	@$(COMPOSE) up -d --wait front
	@$(FRONT) node scripts/verifier-back.mjs || true
	@echo "Front pret : http://localhost:$(FRONT_PORT)"

start-mock: ## Demarre le front sur le faux serveur du back (make mock dans jeux-back, port 18082)
	$(MAKE) start BACK_URL=http://host.docker.internal:18082

stop: ## Arrete le front (et seulement lui)
	$(COMPOSE) down

restart: stop start ## Redemarre le front

sh: ## Ouvre un shell dans le conteneur
	$(FRONT) bash

logs: ## Suit les journaux du serveur de developpement
	$(COMPOSE) logs -f --tail=100 front

ps: ## Etat des conteneurs du projet
	$(COMPOSE) ps

# --------------------------------------------------------------------- qualite

lint: ## oxlint, ESLint et Prettier (verification seule)
	$(FRONT) npm run lint

format: ## Applique Prettier et les corrections automatiques d'ESLint
	$(FRONT) npm run format

typecheck: ## Types (vue-tsc, TypeScript strict)
	$(FRONT) npm run typecheck

test: ## Tests Vitest avec seuil de couverture
	$(FRONT) npm run test

check: ## Avant chaque commit : contrat, lint, types, tests
	$(FRONT) npm run check

quality: check audit ## Avant la PR : check, audit des dependances, construction
	$(FRONT) npm run build

audit: ## Avis de securite : bloque dès « high » pour la production
	$(FRONT) npm audit --omit=dev --audit-level=high

e2e: ## Tests de bout en bout (Playwright, navigateurs dans Docker, faux back)
	$(COMPOSE) --profile outils build e2e
	$(E2E) npm run e2e

e2e-visual: ## Captures d'ecran reelles dans captures/ (a lire avant de conclure)
	$(COMPOSE) --profile outils build e2e
	$(E2E) npm run e2e:captures

e2e-reel: ## Parcours complet contre le VRAI back (lance-le avant : make start dans jeux-back)
	$(COMPOSE) --profile outils build e2e
	$(E2E) env BACK_URL=http://host.docker.internal:18080 npm run e2e:reel

e2e-reel-captures: ## Le parcours a trois contre le VRAI back, avec des captures dans captures/essai-* (a lire)
	$(COMPOSE) --profile outils build e2e
	$(E2E) env BACK_URL=http://host.docker.internal:18080 CAPTURES=1 npx playwright test --project=reel -g "à trois"

# --------------------------------------------------------------------- contrat du back (JF-002)

api-update: ## Fige le contrat du back : make api-update ref=<sha du commit du back>
	@test -n "$(ref)" || { echo "Donne le commit du back : make api-update ref=<sha>"; exit 1; }
	./scripts/api-update.sh $(ref)
	$(FRONT) npm run api:generer

api-verify: ## Echoue si les types generes ne correspondent pas au contrat fige
	$(FRONT) npm run api:verifier

dessin-vecteurs: ## Regenere docs/dessin-vecteurs.json (apres un changement VOULU de la rasterisation, docs/dessin.md)
	$(FRONT) env REGENERER_VECTEURS=1 npx vitest run src/fonctionnalites/dessin/vecteurs.test.ts
