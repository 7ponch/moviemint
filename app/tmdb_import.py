import argparse
import sys

from fastapi import HTTPException

from app.database import SessionLocal
from app.services import tmdb_service
from app.tmdb import TMDBClient, TMDBNotConfigured


def main():
    parser = argparse.ArgumentParser(description="Import movies from TMDB")
    sub = parser.add_subparsers(dest="command", required=True)
    movie = sub.add_parser("movie", help="import one movie by TMDB id")
    movie.add_argument("tmdb_ids", type=int, nargs="+")
    lst = sub.add_parser("list", help="import a TMDB list")
    lst.add_argument("name", choices=tmdb_service.MOVIE_LISTS)
    lst.add_argument("--pages", type=int, default=1)
    sub.add_parser("providers", help="refresh where-to-watch data for imported movies")
    tv = sub.add_parser("tv", help="import TV series (with episodes) by TMDB id")
    tv.add_argument("tmdb_ids", type=int, nargs="+")
    args = parser.parse_args()

    try:
        client = TMDBClient()
    except TMDBNotConfigured as exc:
        print(exc, file=sys.stderr)
        return 1

    with SessionLocal() as db:
        if args.command == "movie":
            for tmdb_id in args.tmdb_ids:
                try:
                    m = tmdb_service.import_movie(db, client, tmdb_id)
                    print(f"imported {m.title} ({m.year}) -> id {m.id}")
                except HTTPException as exc:
                    db.rollback()
                    print(f"{tmdb_id}: {exc.detail}", file=sys.stderr)
        elif args.command == "list":
            imported, failed = tmdb_service.import_list(db, client, args.name, args.pages)
            print(f"imported {len(imported)}, failed {len(failed)}")
            for f in failed:
                print(f"  {f['tmdb_id']}: {f['detail']}", file=sys.stderr)
        elif args.command == "tv":
            for tmdb_id in args.tmdb_ids:
                try:
                    s = tmdb_service.import_series(db, client, tmdb_id)
                    print(f"imported {s.title} -> id {s.id}")
                except HTTPException as exc:
                    db.rollback()
                    print(f"{tmdb_id}: {exc.detail}", file=sys.stderr)
        elif args.command == "providers":
            print(f"refreshed {tmdb_service.refresh_providers(db, client)} movies")
    return 0


if __name__ == "__main__":
    sys.exit(main())
