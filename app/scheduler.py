"""Runs the daily job inside the web process, for hosts without a cron (Render's free plan).

A free web service sleeps when nobody visits, so instead of a fixed time the job runs on the
first check of each day that the service is awake. The last run date lives in the database,
so restarts and wake-ups do not repeat it, and an advisory lock keeps two processes from
running it at once.
"""
import json
import logging
import threading
from datetime import datetime, timezone

from sqlalchemy import text

from app.database import SessionLocal
from app.services.jobs import run_daily
from app.tmdb import TMDBClient, TMDBNotConfigured

log = logging.getLogger("moviemint.scheduler")

JOB = "daily"
LOCK_ID = 7_310_501  # any constant shared by every process of this app
FIRST_CHECK_SECONDS = 60
CHECK_EVERY_SECONDS = 30 * 60

_stop = threading.Event()


def run_if_due():
    """Run the daily job unless it already ran today (UTC). Returns the job result or None."""
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        if not db.execute(text("SELECT pg_try_advisory_lock(:id)"), {"id": LOCK_ID}).scalar():
            return None
        try:
            last = db.execute(text("SELECT last_run_on FROM job_runs WHERE name = :n"), {"n": JOB}).scalar()
            if last is not None and last >= today:
                return None
            try:
                client = TMDBClient()
            except TMDBNotConfigured:
                client = None
            result = run_daily(db, client)
            db.execute(text("""
                INSERT INTO job_runs (name, last_run_on, last_result, updated_at)
                VALUES (:n, :d, CAST(:r AS jsonb), now())
                ON CONFLICT (name) DO UPDATE
                SET last_run_on = EXCLUDED.last_run_on, last_result = EXCLUDED.last_result, updated_at = now()
            """), {"n": JOB, "d": today, "r": json.dumps(result)})
            db.commit()
            log.info("daily job done: %s", result)
            return result
        finally:
            db.rollback()
            db.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": LOCK_ID})
            db.commit()


def _loop():
    wait = FIRST_CHECK_SECONDS
    while not _stop.wait(wait):
        try:
            run_if_due()
        except Exception:  # keep the loop alive; the next check tries again
            log.exception("daily job failed")
        wait = CHECK_EVERY_SECONDS


def start():
    _stop.clear()
    threading.Thread(target=_loop, name="moviemint-scheduler", daemon=True).start()


def stop():
    _stop.set()
