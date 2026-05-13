SHELL := /bin/bash

BACKEND_REQUIREMENTS := backend/requirements.txt
BACKEND_VENV_ACTIVATE := backend/.venv/bin/activate
BACKEND_MISSING_MESSAGE := Backend dependencies are unavailable because backend/requirements.txt is missing.
BACKEND_VENV_MISSING_MESSAGE := Backend virtualenv is missing. Run make install-backend first.

.PHONY: help install install-frontend install-backend frontend-dev backend-dev dev test test-frontend test-backend build clean

help:
	@echo "make install           Install frontend and backend dependencies"
	@echo "make install-frontend  Install frontend dependencies"
	@echo "make install-backend   Install backend dependencies"
	@echo "make frontend-dev      Start Vite from frontend/"
	@echo "make backend-dev       Start FastAPI from backend/"
	@echo "make dev               Start backend and frontend together"
	@echo "make test              Run frontend and backend tests"
	@echo "make test-frontend     Run frontend tests"
	@echo "make test-backend      Run backend tests"
	@echo "make build             Build frontend"
	@echo "make clean             Remove local build/test artifacts"

install: install-frontend install-backend

install-frontend:
	cd frontend && npm install

install-backend:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE)"; \
		exit 1; \
	fi

frontend-dev:
	cd frontend && npm run dev

backend-dev:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		if [[ ! -f "$(BACKEND_VENV_ACTIVATE)" ]]; then echo "$(BACKEND_VENV_MISSING_MESSAGE)"; exit 1; fi; \
		cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE)"; \
		exit 1; \
	fi

dev:
	@if [[ ! -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		echo "$(BACKEND_MISSING_MESSAGE)"; \
		exit 1; \
	fi; \
	if [[ ! -f "$(BACKEND_VENV_ACTIVATE)" ]]; then \
		echo "$(BACKEND_VENV_MISSING_MESSAGE)"; \
		exit 1; \
	fi; \
	( cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000 ) & \
	backend_pid=$$!; \
	trap 'kill $$backend_pid 2>/dev/null || true' EXIT INT TERM; \
	cd frontend && npm run dev

test: test-frontend test-backend

test-frontend:
	cd frontend && npm run test

test-backend:
	@if [[ -f "$(BACKEND_REQUIREMENTS)" ]]; then \
		if [[ ! -f "$(BACKEND_VENV_ACTIVATE)" ]]; then echo "$(BACKEND_VENV_MISSING_MESSAGE)"; exit 1; fi; \
		cd backend && source .venv/bin/activate && pytest; \
	else \
		echo "$(BACKEND_MISSING_MESSAGE)"; \
		exit 1; \
	fi

build:
	cd frontend && npm run build

clean:
	rm -rf backend/.venv frontend/dist frontend/coverage
