.PHONY: setup dev-tools dev-backend dev-web dev-web-mock openapi test lint build docker e2e

setup:
	uv sync --locked --python 3.13
	pnpm --dir web install --frozen-lockfile

dev-tools:
	uv run outlook-tools serve --fake

dev-backend:
	APP_DATA_DIR=./data OUTLOOK_TOOLS_BACKEND=fake uv run uvicorn app.main:app --reload --reload-dir packages/backend/src --port 8000

dev-web:
	pnpm --dir web dev

dev-web-mock:
	pnpm --dir web dev:mock

openapi:
	uv run python -m app.export_openapi

test:
	uv run pytest packages/tools/tests -m 'not live'
	uv run pytest packages/backend/tests
	pnpm --dir web test

lint:
	uv run ruff check packages/backend packages/tools
	pnpm --dir web check

build:
	pnpm --dir web build

docker:
	docker build -t outlook-ai:local .

e2e:
	bash tests/e2e/run.sh
