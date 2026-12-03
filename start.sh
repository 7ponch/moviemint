#!/bin/sh
# Production start: bring the database schema up to date, then serve the API and the frontend.
set -e
python -m alembic upgrade head
exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
