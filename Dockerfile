# userdb API. Two stages so the runtime image carries no SDK: ~110 MB aspnet
# base rather than ~800 MB.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restore before copying the sources so a code-only change does not re-download
# every package.
COPY src/UserDb.Domain/UserDb.Domain.csproj                 UserDb.Domain/
COPY src/UserDb.Infrastructure/UserDb.Infrastructure.csproj UserDb.Infrastructure/
COPY src/UserDb.Api/UserDb.Api.csproj                       UserDb.Api/
RUN dotnet restore UserDb.Api/UserDb.Api.csproj

COPY src/ .
RUN dotnet publish UserDb.Api/UserDb.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app

# The aspnet image ships neither curl nor wget, so a HEALTHCHECK reaching for
# either reports unhealthy on a perfectly healthy container.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build /app .

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080

# /api/health round-trips a command to Mongo, so this distinguishes "process is
# listening" from "process is listening and can actually reach its database" —
# the latter is the only one worth acting on.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/api/health >/dev/null || exit 1

# Non-root user the base image ships with.
USER $APP_UID

ENTRYPOINT ["dotnet", "UserDb.Api.dll"]
