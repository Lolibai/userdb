# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Dev (no build, auto-restart): `npm run dev` — `nodemon` + `ts-node`, configured in [nodemon.json](nodemon.json) (watches `src/` and `.env`, restarts on `.ts`/`.json` changes)
- Build: `npm run build` (`tsc` → `dist/`), then `npm start` (`node dist/app.js`). Listens on `PORT` from the environment, default 8081
- Typecheck only: `npm run typecheck` (`tsc --noEmit`) — must be clean, the project is on full `strict`
- API docs: http://localhost:8081/api-docs (Swagger UI) and `/api-docs.json` (the raw OpenAPI 3 document) — generated at boot from the `@openapi` blocks in the route files
- Tests: `npm test` (Jest + ts-jest, specs in [tests/](tests/)); `npm run test:coverage` enforces a 100% statements/branches/functions/lines threshold and fails the run below it
- No linter exists
- Connection settings come from an env file (see [.env.example](.env.example)): `MONGO_URI` (default `mongodb://localhost/userdb`), `MONGO_DB` (passed as `dbName`), and `PORT`
- **`npm run dev` reads `.env.dev`, everything else reads `.env`** — nodemon sets `NODE_ENV=development` and [src/config.ts](src/config.ts) picks the file from it. `ENV_FILE=<path>` overrides both. All env files are gitignored except `.env.example`

## Architecture

Express + Mongoose REST API with a Socket.IO layer for user online/offline presence. TypeScript compiled to CommonJS; sources in `src/`, output in `dist/` (gitignored).

[src/server.ts](src/server.ts) is the entry point (`main`, `npm start`, nodemon): it connects Mongo, creates the Socket.IO server and listens. [src/app.ts](src/app.ts) exports `createApp()`, which builds the Express app with no side effects — that split is what makes the app testable with supertest.

Request path: `src/app.ts` → `src/routes/*.routes.ts` → `src/controllers/*.controller.ts` → `src/models/user.model.ts`. `src/services/` holds cross-cutting auth and socket logic. `src/types/` holds shared types and the global augmentations. Both routers are mounted under `/api`.

There is one model, `User` (`name` unique, `password` bcrypt hash, `status` boolean = online flag). [src/models/user.model.ts](src/models/user.model.ts) exports the `IUser` field interface and the `UserDocument` (`HydratedDocument<IUser>`) alias alongside the default model export.

### TypeScript setup

- `strict: true`, `esModuleInterop: true`, `rootDir: src`, `outDir: dist`. `noUnusedLocals`/`noUnusedParameters` are deliberately off.
- **`ts-node.files` must stay `true`.** ts-node compiles per-file and would otherwise ignore the ambient declarations in `src/types/`, so `npm run dev` fails with TS7016/TS7017 while `npm run build` succeeds.
- **`removeComments` must stay `false`.** `swagger-jsdoc` re-reads the route files from disk at runtime and takes the spec from their `@openapi` comments; enabling it would silently empty the API docs.
- Shared types live in [src/types/auth.ts](src/types/auth.ts): `DecodedUser` (the JWT payload shape), `SocketData`, and the `AppServer`/`AppSocket` aliases that carry `SocketData` through the Socket.IO generics.
- [src/types/global.d.ts](src/types/global.d.ts) declares `global.io` and augments `Express.Request` with `decodedJWT`.

### API docs

[src/swagger.ts](src/swagger.ts) holds the whole OpenAPI 3.0.3 definition — shared schemas, reusable error responses, tags, and the security scheme. Route files carry only their own path-level `@openapi` block and `$ref` into those components.

- The security scheme is **`apiKey` in the `Authorization` header, not `http`/`bearer`** — `protectRoute` reads the header verbatim, so a bearer scheme would make the UI send an unusable `Bearer <token>` value. `security: []` on an operation marks it public (only `POST /user` and `POST /login`).
- `routeGlob` in [src/swagger.ts](src/swagger.ts) switches extension on `__filename` — `routes/*.ts` under `npm run dev` (ts-node runs from `src/`), `routes/*.js` under `npm start` (from `dist/`). A hardcoded `*.js` yields an empty spec in dev.
- **The glob must be forward-slashed.** `routeGlobPath` normalises it, because the underlying `glob` treats a Windows backslash as an escape and silently matches nothing.
- [tests/swagger.test.ts](tests/swagger.test.ts) asserts every operation has a summary, a tag, a 200 and (when guarded) a 401, and that every `$ref` resolves — so a new endpoint with a missing or broken doc block fails the suite.

### Auth

JWT (`jsonwebtoken`) with a **hardcoded SECRET string duplicated verbatim in three files**: [src/controllers/auth.controller.ts](src/controllers/auth.controller.ts), [src/services/auth.service.ts](src/services/auth.service.ts), [src/services/token.service.ts](src/services/token.service.ts). Change one and you must change all three.

- HTTP: `protectRoute` middleware from [src/services/auth.service.ts](src/services/auth.service.ts) guards every route except `POST /api/user` (registration) and `POST /api/login`. The token is read from the raw `Authorization` header — **no `Bearer ` prefix**.
- Sockets: `chackSocketForToken` in [src/services/token.service.ts](src/services/token.service.ts) reads the token from `socket.handshake.query.token`, used as Socket.IO middleware. It rejects the handshake via `next(new Error(...))` on every failure path, so a connected socket always has a verified `socket.data.decodedJWT` — the socket listeners rely on that.
- `jwt.verify` is called synchronously (it is not a promise) and its result is cast to `DecodedUser`.
- The whole user document (including the password hash) is signed into the JWT payload in `auth.controller.login`.

### Socket.IO presence

`src/app.ts` creates the `io` instance (Socket.IO 4), assigns it to `global.io`, and passes it to `onconnect` in [src/services/sockets/websocket.service.ts](src/services/sockets/websocket.service.ts). Controllers reach the socket layer through `global.io` (e.g. `createUser` emits `new user`). CORS origin is pinned to `http://localhost:3000` (the expected frontend).

Events emitted to clients: `new user` (from `createUser`), `status change` (JSON string, on socket connect/disconnect — flips `User.status` in Mongo).

### Tests

- Jest + ts-jest, specs in [tests/](tests/), type-checked through `tsconfig.test.json` (which resets `rootDir` to `.`; `npm run typecheck` runs both projects).
- The `User` model is `jest.mock`ed everywhere — no database is involved, and rejected queries are how the `catch` branches get exercised.
- [tests/setup.ts](tests/setup.ts) points `ENV_FILE` at a file that does not exist, so tests never load real credentials.
- **The 100% threshold is enforced, so new code needs new tests or `npm run test:coverage` fails.** Ambient `.d.ts` files are excluded; `src/types/auth.ts` is type-only and elided at compile time, so it never appears in the report.

### Conventions in this codebase

- Error responses use a shared `ERROR_CODES` map that is **copy-pasted** into `auth.controller.ts` and `auth.service.ts` rather than shared.
- All Mongoose access is `async`/`await` (Mongoose 8 removed callback APIs). Query failures are handled by a `try`/`catch` around the `await` that writes the same error response the old `if (err)` branch did.
- Responses are mostly written as separate `res.status(...)` then `res.json(...)` calls.
- **Every branch that writes an error response must `return`.** Express does not stop the handler for you, and a second `res.json()` throws `ERR_HTTP_HEADERS_SENT` from an async context, which Node 18+ turns into a process exit. The same applies to `protectRoute`: respond *and* return, never fall through to `next()`.
- `GET /api/users` expects `orderBy`, `order`, `page`, `perPage` query params and returns `{ total, users }`; `page` is 1-based. `req.query` values are `string | string[] | ParsedQs`, so they are coerced through locals at the top of `getAllUsers`.
- New endpoints must carry the `@route`/`@group`/`@param` JSDoc block in the route file or they will not appear in Swagger.
