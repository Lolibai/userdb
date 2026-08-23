## Run

Dev: `npm run dev` (reads `.env.dev`)

Build and run: `npm run build && npm start` (reads `.env`)

Tests: `npm test` — `npm run test:coverage` enforces 100% coverage.

Requires a MongoDB reachable at `MONGO_URI` (see [.env.example](.env.example)).

## API docs

Swagger UI: http://localhost:8081/api-docs — OpenAPI 3 document at `/api-docs.json`.

Authenticate with the token from `POST /api/login`, pasted into the **Authorize**
box verbatim — the `Authorization` header takes no `Bearer ` prefix.
