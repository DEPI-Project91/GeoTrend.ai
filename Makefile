.PHONY: up down logs build migrate test-api

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build

migrate:
	docker compose exec api alembic upgrade head

test-api:
	docker compose exec api pytest
