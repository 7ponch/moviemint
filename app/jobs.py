"""Daily maintenance. Run it once a day (Task Scheduler / cron):

    python -m app.jobs daily          refresh followed series from TMDB, send episode notifications
    python -m app.jobs providers      refresh where-to-watch data for all TMDB movies
"""
import argparse
import sys

from app.database import SessionLocal
from app.services import tmdb_service
from app.services.jobs import run_daily
from app.tmdb import TMDBClient, TMDBNotConfigured


def main():
    parser = argparse.ArgumentParser(description="MovieMint background jobs")
    parser.add_argument("job", choices=["daily", "providers"])
    args = parser.parse_args()

    try:
        client = TMDBClient()
    except TMDBNotConfigured:
        client = None
        print("TMDB_API_KEY not set: skipping TMDB refresh", file=sys.stderr)

    with SessionLocal() as db:
        if args.job == "daily":
            print(run_daily(db, client))
        elif client is None:
            return 1
        else:
            print(f"refreshed {tmdb_service.refresh_providers(db, client)} movies")
    return 0


if __name__ == "__main__":
    sys.exit(main())
