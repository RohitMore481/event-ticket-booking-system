# Event Ticket Booking System

Monorepo for an Event Ticket Booking System built with Node.js, Express, TypeScript, Prisma, PostgreSQL, React, Vite, and Tailwind CSS.

## Structure

- `backend/` — Express API, Prisma configuration, and backend tests
- `frontend/` — React and TypeScript Vite application
- `docker-compose.yml` — development and test PostgreSQL services

## Backend setup

1. Copy `backend/.env.example` to `backend/.env`.
2. Start PostgreSQL: `docker compose up -d postgres postgres-test`.
3. From `backend/`, install dependencies and generate Prisma: `npm install && npm run prisma:generate`.
4. Start development: `npm run dev`.

## Frontend setup

1. Copy `frontend/.env.example` to `frontend/.env`.
2. From `frontend/`, run `npm install && npm run dev`.

## Verification

- Backend typecheck: `npm run typecheck`
- Backend tests: `npm test`
- Frontend typecheck: `npm run typecheck`
- Frontend build: `npm run build`

Docker Desktop must be running before starting PostgreSQL containers.
