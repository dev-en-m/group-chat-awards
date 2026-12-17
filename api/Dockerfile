# Build stage: compile the api and goose.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api
# Only the Postgres driver for goose. This keeps the binary small.
RUN CGO_ENABLED=0 GOBIN=/out go install -ldflags="-s -w" \
    -tags='no_clickhouse no_libsql no_mssql no_mysql no_sqlite3 no_vertica no_ydb' \
    github.com/pressly/goose/v3/cmd/goose@latest

# Final stage: a small image with a non-root user.
FROM alpine:3.22
RUN adduser -D -u 10001 app
COPY --from=build /out/api /out/goose /usr/local/bin/
COPY internal/store/migrations /migrations
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/
USER app
EXPOSE 8080
ENTRYPOINT ["docker-entrypoint.sh"]