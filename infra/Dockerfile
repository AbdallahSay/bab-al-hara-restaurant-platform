# Production image for a single-restaurant installation.
# Build context is the repository root (see infra/compose.yaml).
# Stages:
#   frontend  - builds the Angular application
#   build     - restores and publishes the ASP.NET Core API
#   migrator  - one-off EF Core migration runner (dotnet-ef from the repo tool manifest)
#   runtime   - the API serving the Angular build from wwwroot (default target)

FROM node:24-alpine AS frontend
WORKDIR /source/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0.405-alpine3.24 AS build
WORKDIR /source
COPY . .
RUN dotnet restore backend/BabAlHara.sln --locked-mode \
    && dotnet publish backend/src/BabAlHara.Api/BabAlHara.Api.csproj \
        --configuration Release \
        --no-restore \
        --output /app/publish \
        /p:UseAppHost=false
COPY --from=frontend /source/frontend/dist/bab-al-hara-web/browser/ /app/publish/wwwroot/

FROM build AS migrator
WORKDIR /source
RUN dotnet tool restore
ENTRYPOINT ["sh", "-c", "dotnet tool run dotnet-ef database update --project backend/src/BabAlHara.Infrastructure/BabAlHara.Infrastructure.csproj --startup-project backend/src/BabAlHara.Api/BabAlHara.Api.csproj --configuration Release --no-build --connection \"$ConnectionStrings__Database\""]

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-alpine3.24 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "BabAlHara.Api.dll"]
