SHELL := /bin/bash

BACKEND_REQUIREMENTS := backend/requirements.txt
BACKEND_MISSING_MESSAGE := Backend is not scaffolded yet. Task 2 will add backend/requirements.txt.

.PHONY: help install install-frontend install-backend frontend-dev backend-dev dev test test-frontend test-backend build clean

help:
	@echo "make install           Install frontend dependencies; backend is skipped until Task 2"
	@echo "make install-frontend  Install frontend dependencies"
	@echo "make install-backend   Install backend dependencies when backend/ exists"
	@echo "make frontend-dev      Start Vite from frontend/"
	@echo "make backend-dev       Start FastAPI from backend/ after Task 2"
	@echo "make dev               Start available dev services"
	@echo "make test              Run available frontend/backend tests"
	@echo "make test-frontend     Run frontend tests"
	@echo "make test-backend      Run backend tests when backend/ exists"
	@echo "make build             Build frontend"
	@echo "make clean             Remove local build/test artifacts"

install: install-frontend install-backend

install-frontend:
	cd frontend && npm install

install-backend:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE) Skipping backend dependency install."; \
	fi

frontend-dev:
	cd frontend && npm run dev

backend-dev:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE) Cannot start backend-dev."; \
		exit 1; \
	fi

dev:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		( cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000 ) & \
	else \
		echo "$(BACKEND_MISSING_MESSAGE) Starting frontend only."; \
	fi; \
	cd frontend && npm run dev

test: test-frontend test-backend

test-frontend:
	cd frontend && npm run test

test-backend:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		cd backend && source .venv/bin/activate && pytest; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE) Skipping backend tests."; \
	fi

build:
	cd frontend && npm run build

clean:
	rm -rf backend/.venv frontend/dist frontend/coverage
