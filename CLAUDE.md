# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Run: `dotnet run --project src/UserDb.Api` (Development reads `.env.dev`; set `ASPNETCORE_ENVIRONMENT=Production` to read `.env`)
- Build: `dotnet build`
- Tests: `dotnet test` — **the coverage gate is on by default** (100% line, branch and method) and the run fails below it
- API docs: `/api-docs` (Swagger UI), `/api-docs/v1.json` (OpenAPI document)
- No linter or formatter is configured

`dotnet run` picks up `Properties/launchSettings.json` and will ignore `ASPNETCORE_URLS`/`ASPNETCORE_ENVIRONMENT` unless you pass `--no-launch-profile`.

## Environment

Settings come from an env file loaded by `DotNetEnv`, then read through `IConfiguration`.

- **Development reads `.env.dev`, everything else `.env`**; `ENV_FILE` overrides both. See `EnvironmentFile.Resolve`.
- **`EnvironmentFile.Locate` walks up from the content root.** The content root is the *project* folder (`src/UserDb.Api`) but the env file sits beside the solution, so looking only in the content root finds nothing and the app starts unconfigured.
- `MONGO_URI` and `JWT_SECRET` are **required**. `ServiceRegistration.Require` reads them **eagerly at registration time, not inside `Configure<T>`** — inside the options lambda the check would not run until the first request, turning a misconfiguration into a 500 instead of a failed start.

## Architecture

Layered, dependencies pointing inwards: `UserDb.Api → UserDb.Infrastructure → UserDb.Domain`. The domain project references no framework packages — persistence, hashing, tokens and realtime are all ports it defines and the outer layers implement.

`Program.cs` is deliberately thin; the wiring lives in `Setup/ServiceRegistration.cs` as `AddMongo`/`AddSecurity`/`AddDomain`/`AddApiDocs`/`AddFrontendCors`. `public partial class Program` at the bottom is what lets `WebApplicationFactory<Program>` boot the real pipeline in tests.

### Auth

- `[Authorize]` sits on the controllers; `[AllowAnonymous]` marks the one public endpoint, login. There is no global filter. Registration is **not** public: self-signup let anyone on the network mint an account, and any account can call the unfiltered `DELETE /api/users`. The first account comes from `AdminSeeder` (`BOOTSTRAP_USER`/`BOOTSTRAP_PASSWORD`) instead.
- The header is standard: `Authorization: Bearer <token>`.
- The JWT payload is minimal — `sub` and `unique_name`. It deliberately does **not** carry the user row.
- **`OnTokenValidated` re-reads the user on every request.** Signature and expiry alone would keep honouring a token whose account has since been deleted; JwtBearer does not check that for you.
- That callback reads `ClaimTypes.NameIdentifier` **first**: ASP.NET's inbound claim mapping rewrites `sub` to it, so looking only for `sub` finds nothing and rejects every request. `JwtTokenService` sets `MapInboundClaims = false` on its own handler so its claims read back exactly as signed — the two handlers behave differently on purpose.
- `ValidationParameters` sets `ClockSkew = TimeSpan.Zero`; the default five minutes silently extends every token.
- Login answers the same message for an unknown name and a wrong password — distinguishing them would leak which names exist.

### Data access

- `MongoUserRepository` guards every id with `ObjectId.TryParse` and treats an unparseable one as a miss. Without it the driver throws and a bad URL segment becomes a 500 instead of a 404.
- Duplicate names surface as Mongo error **11000**, caught and rethrown as `DuplicateUserNameException`. Note it arrives as `MongoWriteException` from an insert but `MongoCommandException` from `FindOneAndUpdate` — both are handled.
- `SetStatusAsync` uses `UpdateOne` and ignores a missing document: a socket can close after its account was deleted, and that must not fault the disconnect handler.
- `UserDocument` maps to the field names Mongoose wrote (`name`, `password`, `status`, `__v`), so a database from the Express era keeps working.
- `UserQueryRequest.OrderBy` is regex-restricted to an allow-list. It reaches a Mongo sort document, so an unchecked value would be a client-controlled field name.

### Errors

`DomainExceptionHandler` maps the domain exceptions onto status codes in one place (404/409/401) and returns `ProblemDetails`. It returns `false` for anything it does not recognise, letting the framework produce a 500. Controllers contain no `try`/`catch`.

### Realtime

`PresenceHub` carries `[Authorize]`, so an unauthenticated connection is rejected **during the handshake** — there is no window where it counts as connected. A browser WebSocket cannot set headers, so `OnMessageReceived` lifts the token from `?access_token=` for `/hubs` paths only.

`IPresenceClient` is a typed hub interface: renaming an event is a compile error rather than a silently dead subscription. The domain broadcasts through `IPresenceNotifier`, implemented by `SignalRPresenceNotifier`, so no domain code references SignalR.

`OnDisconnectedAsync` swallows and logs failures — a disconnect must never take the process down.

### Tests

- xUnit + NSubstitute, coverage by coverlet, configured in `UserDb.Tests.csproj` (so plain `dotnet test` gates it).
- `PipelineTests` boots the real app through `WebApplicationFactory<Program>` with only `IUserRepository` substituted — that is what covers `Program.cs`, routing, validation, the auth handler and Swagger.
- `MongoUserRepositoryTests` are **integration tests** against `MONGO_URI`, in a per-run throwaway collection that is dropped afterwards. Mocking `IMongoCollection` would not exercise what matters here (error codes, ObjectId parsing, real sort/skip/limit). They skip themselves when `MONGO_URI` is unset — coverage will then fall below the gate.
- `CompositionTests` exercises the DI factories and the JwtBearer callbacks; those lambdas only run when something resolves or invokes them, and are easy to leave uncovered.
- `Microsoft.AspNetCore.OpenApi` was removed from the API project. It is unused (the project is on Swashbuckle) and its source generator emitted a 410-line file that dominated the coverage report.
