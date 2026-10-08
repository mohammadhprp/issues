# Issues — developer commands.
.PHONY: help dev api web worker migrate seed test lint fmt docker-up docker-down docker-logs docker-build clean

BACKEND=backend
WEB=web
COMPOSE=deploy/compose/docker-compose.yml

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

dev: docker-up ## Alias for docker-up

api: ## Run the Go API locally (needs PostgreSQL)
	cd $(BACKEND) && go run ./cmd/api serve

worker: ## Run the background worker locally
	cd $(BACKEND) && go run ./cmd/api worker

web: ## Run the Next.js dev server
	cd $(WEB) && pnpm install && pnpm dev

migrate: ## Apply database migrations
	cd $(BACKEND) && go run ./cmd/api migrate

seed: ## Seed demo data
	cd $(BACKEND) && go run ./cmd/api seed

test: ## Run backend + frontend tests
	cd $(BACKEND) && go test ./...
	cd $(WEB) && pnpm test

lint: ## Lint backend and frontend
	cd $(BACKEND) && go vet ./...
	cd $(WEB) && pnpm lint

fmt: ## Format backend code
	cd $(BACKEND) && gofmt -w .

docker-up: ## Build and start the full Docker Compose stack
	bash deploy/scripts/start.sh

docker-down: ## Stop the stack
	docker compose -f $(COMPOSE) down

docker-logs: ## Tail logs
	docker compose -f $(COMPOSE) logs -f

docker-build: ## Build images
	docker compose -f $(COMPOSE) build

clean: ## Remove containers and volumes
	docker compose -f $(COMPOSE) down -v
