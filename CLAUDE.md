# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Dev (watch mode): `npm run dev` — `nest start --watch`, reads `.env.dev`
- Build: `npm run build` (`nest build` → `dist/`), then `npm start` (`node dist/main.js`), reads `.env`
- Typecheck: `npm run typecheck` (`tsc --noEmit`) — must be clean, the project is on full `strict`
- Tests: `npm test`; `npm run test:coverage` enforces a **100% statements/branches/functions/lines** threshold and fails the run below it
- Migrations: `npm run migration:generate src/database/migrations/<Name>`, `npm run migration:run`, `npm run migration:revert`
- API docs: http://localhost:8081/api-docs (Swagger UI), `/api-docs.json` (raw OpenAPI 3)
- No linter exists

## Environment

Settings come from an env file (see [.env.example](.env.example)), loaded by `@nestjs/config`.

- **`npm run dev` reads `.env.dev`, everything else reads `.env`** — `resolveEnvFile()` in [src/config/configuration.ts](src/config/configuration.ts) picks the file from `NODE_ENV`. `ENV_FILE=<path>` overrides both. Every env file is gitignored except `.env.example`.
- `DATABASE_URL` and `JWT_SECRET` are **required** — `configuration()` throws at startup naming the missing key rather than booting half-configured.
- **Two database roles.** `DATABASE_URL` is the runtime role (DML only). `DATABASE_URL_MIGRATIONS` is the owner role (DDL) and is used *only* by the migration CLI through [src/database/data-source.ts](src/database/data-source.ts). `synchronize` is `false` everywhere; schema changes go through migrations.

## Architecture

NestJS 11 + TypeORM + PostgreSQL. Sources in `src/`, build output in `dist/` (gitignored).

[src/main.ts](src/main.ts) exports `bootstrap()` and only calls it under `require.main === module`, so it is importable by tests. It sets the global `api` prefix — with `api-docs` and `api-docs.json` excluded, or the docs URLs would move.

Three feature modules:

- **`users/`** — `User` entity, `UsersService` (all repository access), `UsersController`, and the DTOs. Every response goes through `UserDto.from()`.
- **`auth/`** — `AuthService` (login, token verification), `JwtStrategy`, `JwtAuthGuard`, `AuthController`.
- **`presence/`** — `PresenceGateway`, the Socket.IO layer.

### Circular dependencies

`UsersModule → PresenceModule → AuthModule → UsersModule` is a genuine cycle: the controller announces new users over the socket, and the gateway writes presence back through `UsersService`. Every edge in that cycle uses `forwardRef()`, at the module *and* the injection site (`@Inject(forwardRef(() => X))`). **Dropping any one of them makes Nest fail at startup** with "the module at index [0] is undefined" — it is not a warning. `users.module.spec.ts` and `presence.module.spec.ts` assert the forwardRefs resolve.

### Auth

- `JwtAuthGuard` is registered globally via `APP_GUARD`, so **every route requires a token unless marked `@Public()`**. Only `POST /api/users` (registration) and `POST /api/auth/login` are public.
- The header is standard: `Authorization: Bearer <token>`.
- The JWT payload is minimal — `{ sub, name }`. It deliberately does **not** carry the user row.
- `JwtStrategy.validate` re-reads the user on every request, so a token for a deleted account stops working immediately. `findById` throws `NotFoundException`; the strategy converts that to `UnauthorizedException` so a 404 never escapes the auth layer.
- Login answers the same message for an unknown name and a wrong password — distinguishing them would leak which names exist.

### Data access

- `User.password` is `select: false`, so it stays out of every query that does not ask for it. `findByNameWithPassword` is the one place that selects it.
- **`repository.delete({})` throws** — TypeORM rejects empty criteria. `removeAll` uses a query builder instead.
- Unique-violation errors (Postgres `23505`) are translated to `ConflictException` in `UsersService`; anything else is rethrown untouched.
- `QueryUsersDto.orderBy` is restricted to an allow-list (`SORTABLE_COLUMNS`). It reaches an `ORDER BY`, so an unchecked value would be a client-controlled column name.

### Validation

A global `ValidationPipe` runs with `whitelist`, `forbidNonWhitelisted` and `transform`. Unknown body properties are a 400, not silently dropped. Query strings are coerced by `@Type(() => Number)` in the DTOs.

### Socket.IO presence

`PresenceGateway` authenticates in **`afterInit` via `server.use()` middleware, not in `handleConnection`** — `handleConnection` fires after the handshake completes, so a bad client would briefly count as connected. Rejecting in middleware produces a proper `connect_error`. Anything past that point has a verified `socket.data`.

- Token comes from `auth.token` or `?token=` on the handshake.
- Events: `status change` (`{ id, name, status }`) on connect/disconnect, `new user` (a `UserDto`) on registration.
- Both handlers swallow and log failures — a disconnect must never take the process down.

### Tests

- Jest + ts-jest, specs colocated as `src/**/*.spec.ts`, `rootDir` is `src`.
- Repositories are mocked with `getRepositoryToken(User)`; no database is involved.
- [test/jest.setup.ts](test/jest.setup.ts) points `ENV_FILE` at a file that does not exist, so tests never load real credentials.
- **The 100% threshold is enforced, so new code needs new tests.** Only `src/database/migrations/**` is excluded — migrations are DDL against a real database.
- Lazy arrows inside decorators (`forwardRef(() => X)`, `@Type(() => Number)`) count toward function coverage and need a test that actually invokes them.
