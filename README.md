# userdb

User directory REST API — NestJS, Prisma and PostgreSQL, with a Socket.IO
presence layer.

## Run

```bash
npm ci
cp .env.example .env.dev        # then fill in DATABASE_URL and JWT_SECRET
npm run migrate:deploy:dev      # creates the users table
npm run dev                     # reads .env.dev
```

Production build: `npm run build && npm start` (reads `.env`).

## Test

```bash
npm test                        # unit tests
npm run test:coverage           # enforces 100% coverage
```

## API docs

Swagger UI at http://localhost:8081/api-docs, raw OpenAPI 3 at `/api-docs.json`.

Log in through `POST /api/auth/login`, then paste the token into **Authorize**.
Requests carry it as `Authorization: Bearer <token>`.
