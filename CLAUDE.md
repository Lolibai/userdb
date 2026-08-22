# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Dev (no build, auto-restart): `npm run dev` — runs `src/app.ts` through `ts-node-dev`
- Build: `npm run build` (`tsc` → `dist/`), then `npm start` (`node dist/app.js`). Listens on port 8081, hardcoded in [src/app.ts](src/app.ts)
- Typecheck only: `npm run typecheck` (`tsc --noEmit`) — must be clean, the project is on full `strict`
- Swagger UI: http://localhost:8081/api-docs — generated at boot from JSDoc comments in the route files
- No test runner or linter exists (`npm test` is the npm placeholder that exits 1)
- Requires a local MongoDB at `mongodb://localhost/userdb` (see [src/config.ts](src/config.ts))

## Architecture

Express + Mongoose REST API with a Socket.IO layer for user online/offline presence. TypeScript compiled to CommonJS; sources in `src/`, output in `dist/` (gitignored).

Request path: `src/app.ts` → `src/routes/*.routes.ts` → `src/controllers/*.controller.ts` → `src/models/user.model.ts`. `src/services/` holds cross-cutting auth and socket logic. `src/types/` holds shared types and the hand-written `.d.ts` shims for `express-swagger-generator` and `express-swaggerize-ui` (neither publishes types). Both routers are mounted under `/api`.

There is one model, `User` (`name` unique, `password` bcrypt hash, `status` boolean = online flag). [src/models/user.model.ts](src/models/user.model.ts) exports the `IUser` field interface and the `UserDocument` (`HydratedDocument<IUser>`) alias alongside the default model export.

### TypeScript setup

- `strict: true`, `esModuleInterop: true`, `rootDir: src`, `outDir: dist`. `noUnusedLocals`/`noUnusedParameters` are deliberately off.
- **`removeComments` must stay `false`.** `express-swagger-generator` parses the *compiled* `dist/routes/*.js` at runtime; enabling it would silently empty the API docs.
- Shared types live in [src/types/auth.ts](src/types/auth.ts): `DecodedUser` (the JWT payload shape), `SocketData`, and the `AppServer`/`AppSocket` aliases that carry `SocketData` through the Socket.IO generics.
- [src/types/global.d.ts](src/types/global.d.ts) declares `global.io` and augments `Express.Request` with `decodedJWT`.

### Auth

JWT (`jsonwebtoken`) with a **hardcoded SECRET string duplicated verbatim in three files**: [src/controllers/auth.controller.ts](src/controllers/auth.controller.ts), [src/services/auth.service.ts](src/services/auth.service.ts), [src/services/token.service.ts](src/services/token.service.ts). Change one and you must change all three.

- HTTP: `protectRoute` middleware from [src/services/auth.service.ts](src/services/auth.service.ts) guards every route except `POST /api/user` (registration) and `POST /api/login`. The token is read from the raw `Authorization` header — **no `Bearer ` prefix**.
- Sockets: `chackSocketForToken` in [src/services/token.service.ts](src/services/token.service.ts) reads the token from `socket.handshake.query.token`, used as Socket.IO middleware, and stashes the payload on `socket.data.decodedJWT`.
- `jwt.verify` is called synchronously (it is not a promise) and its result is cast to `DecodedUser`.
- The whole user document (including the password hash) is signed into the JWT payload in `auth.controller.login`.

### Socket.IO presence

`src/app.ts` creates the `io` instance (Socket.IO 4), assigns it to `global.io`, and passes it to `onconnect` in [src/services/sockets/websocket.service.ts](src/services/sockets/websocket.service.ts). Controllers reach the socket layer through `global.io` (e.g. `createUser` emits `new user`). CORS origin is pinned to `http://localhost:3000` (the expected frontend).

Events emitted to clients: `new user` (from `createUser`), `status change` (JSON string, on socket connect/disconnect — flips `User.status` in Mongo).

### Conventions in this codebase

- Error responses use a shared `ERROR_CODES` map that is **copy-pasted** into `auth.controller.ts` and `auth.service.ts` rather than shared.
- All Mongoose access is `async`/`await` (Mongoose 8 removed callback APIs). Query failures are handled by a `try`/`catch` around the `await` that writes the same error response the old `if (err)` branch did.
- Responses are mostly written as separate `res.status(...)` then `res.json(...)` calls.
- Validation failures in `auth.controller.login` write a response but do **not** return, so execution continues — be aware when editing that flow.
- `GET /api/users` expects `orderBy`, `order`, `page`, `perPage` query params and returns `{ total, users }`; `page` is 1-based. `req.query` values are `string | string[] | ParsedQs`, so they are coerced through locals at the top of `getAllUsers`.
- New endpoints must carry the `@route`/`@group`/`@param` JSDoc block in the route file or they will not appear in Swagger.
