# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Run the server: `node app` (listens on port 8081, hardcoded in [app.js](app.js))
- Swagger UI: http://localhost:8081/api-docs — generated at boot from JSDoc comments in `routes/*.js`
- No test runner, linter, or build step exists (`npm test` is the npm placeholder that exits 1)
- Requires a local MongoDB at `mongodb://localhost/userdb` (see [config.js](config.js))

## Architecture

Express + Mongoose REST API with a Socket.IO layer for user online/offline presence. Plain CommonJS, no transpiler.

Request path: `app.js` → `routes/*.routes.js` → `controllers/*.controller.js` → `models/user.model.js`. `services/` holds cross-cutting auth and socket logic. Both routers are mounted under `/api`.

There is one model, `User` (`name` unique, `password` bcrypt hash, `status` boolean = online flag).

### Auth

JWT (`jsonwebtoken`) with a **hardcoded SECRET string duplicated verbatim in three files**: [controllers/auth.controller.js](controllers/auth.controller.js), [services/auth.service.js](services/auth.service.js), [services/token.service.js](services/token.service.js). Change one and you must change all three.

- HTTP: `protectRoute` middleware from [services/auth.service.js](services/auth.service.js) guards every route except `POST /api/user` (registration) and `POST /api/login`. The token is read from the raw `Authorization` header — **no `Bearer ` prefix**.
- Sockets: `chackSocketForToken` in [services/token.service.js](services/token.service.js) reads the token from the connection query string (`socket.request._query.token`), used as Socket.IO middleware.
- The whole user document (including the password hash) is signed into the JWT payload in `auth.controller.login`.

### Socket.IO presence

`app.js` creates the `io` instance, assigns it to `global.io`, and passes it to `onconnect` in [services/sockets/websocket.service.js](services/sockets/websocket.service.js). Controllers reach the socket layer through `global.io` (e.g. `createUser` emits `new user`). Origins are pinned to `localhost:3000` (the expected frontend).

Events emitted to clients: `new user` (from `createUser`), `status change` (JSON string, on socket connect/disconnect — flips `User.status` in Mongo).

### Conventions in this codebase

- Error responses use a shared `ERROR_CODES` map that is **copy-pasted** into `auth.controller.js` and `auth.service.js` rather than shared.
- Controllers mix `async/await`, promise chains, and Mongoose callbacks; responses are written as separate `res.status(...)` then `res.json(...)` calls.
- Validation failures in `auth.controller.login` write a response but do **not** return, so execution continues — be aware when editing that flow.
- `GET /api/users` expects `orderBy`, `order`, `page`, `perPage` query params and returns `{ total, users }`; `page` is 1-based.
- New endpoints must carry the `@route`/`@group`/`@param` JSDoc block in the route file or they will not appear in Swagger.
