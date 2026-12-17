#!/bin/sh
# Migrations run at container start. If they fail, the container stops and the old one keeps running.
set -e
goose -dir /migrations postgres "$DATABASE_URL" up
exec api