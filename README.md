# userdb

User directory REST API — ASP.NET Core, MongoDB and SignalR.

## Run

```bash
cp .env.example .env.dev        # fill in MONGO_URI and JWT_SECRET
dotnet run --project src/UserDb.Api
```

For a production-style run: `ASPNETCORE_ENVIRONMENT=Production dotnet run --project src/UserDb.Api`
(reads `.env` instead of `.env.dev`).

## Test

```bash
dotnet test                     # enforces 100% line, branch and method coverage
```

The repository tests run against the Mongo in `MONGO_URI`, in a throwaway
collection that is dropped afterwards. They skip themselves when it is unset.

## API docs

Swagger UI at http://localhost:8081/api-docs, the OpenAPI document at
`/api-docs/v1.json`.

Log in via `POST /api/auth/login`, then paste the token into **Authorize**.
Requests carry it as `Authorization: Bearer <token>`.

## Layout

| Project | Contains |
|---|---|
| `src/UserDb.Domain` | Entities, ports (`IUserRepository`, `IPasswordHasher`, `ITokenService`, `IPresenceNotifier`), services, domain exceptions |
| `src/UserDb.Infrastructure` | Mongo repository and document mapping, bcrypt hasher, JWT token service |
| `src/UserDb.Api` | Controllers, request/response contracts, SignalR hub, composition root |
| `tests/UserDb.Tests` | xUnit suite |

Dependencies point inwards: `Api → Infrastructure → Domain`. The domain
references no framework packages.
