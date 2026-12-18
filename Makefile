# =====VARIABLES=====
COMPOSE_DIR = .docker-compose
SERVICES_DIR = services

# Docker compose files
COMPOSE_INFRA = $(COMPOSE_DIR)/docker-compose.infra.yml
COMPOSE_BE = $(COMPOSE_DIR)/docker-compose.backend.yml
COMPOSE_FE = $(COMPOSE_DIR)/docker-compose.frontend.yml

# Docker compose commands
DC_INFRA = docker compose -p teachloom-infra -f $(COMPOSE_INFRA) --env-file $(COMPOSE_DIR)/.env
DC_BE = docker compose -p teachloom-backend -f $(COMPOSE_BE) --env-file $(SERVICES_DIR)/backend/.env
DC_FE = docker compose -p teachloom-frontend -f $(COMPOSE_FE)

.PHONY: build build-nc test lint format full-check \
		infra \
		be-build be-build-nc be be-attach be-migrate be-hash-password \
		fe-build fe-build-nc fe fe-attach fe-dev

# =====BUILD COMMANDS=====
build: be-build fe-build

build-nc: be-build-nc fe-build-nc

# =====INFRASTRUCTURE=====
infra:
	$(DC_INFRA) up -d

# =====BACKEND=====
be-build:
	@echo "Building backend image..."
	$(DC_BE) build

be-build-nc:
	@echo "Building backend image without build cache..."
	$(DC_BE) build --no-cache

be-migrate:
	$(DC_BE) run --rm backend-migration

be:
	$(DC_BE) up -d backend-service

be-attach:
	$(DC_BE) up backend-service

be-hash-password:
	@PYTHONPATH=src uv run --directory $(SERVICES_DIR)/backend --no-sync python -c "import sys; from getpass import getpass; from utils.security import hash_password; pwd = getpass('Пароль: '); sys.exit('Ошибка: пароль не может быть пустым') if not pwd else print(\"TEACHER_PASSWORD_HASH='\" + hash_password(pwd) + \"'\")"

# =====FRONTEND=====
fe-build:
	@echo "Building frontend image..."
	$(DC_FE) build

fe-build-nc:
	@echo "Building frontend image without build cache..."
	$(DC_FE) build --no-cache

fe:
	$(DC_FE) up -d

fe-attach:
	$(DC_FE) up

fe-dev:
	npm --prefix $(SERVICES_DIR)/frontend run dev

# =====BACKEND CHECKS=====
test:
	$(MAKE) -C $(SERVICES_DIR)/backend test

lint:
	$(MAKE) -C $(SERVICES_DIR)/backend lint

format:
	$(MAKE) -C $(SERVICES_DIR)/backend format

full-check: format lint test
