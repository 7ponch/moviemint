from app.services import notification_service, tmdb_service


def run_daily(db, client=None):
    """Refresh followed series from TMDB (when a client is given) and send new-episode notifications."""
    refreshed = tmdb_service.refresh_followed_series(db, client) if client is not None else 0
    upcoming = 0
    if client is not None:
        # keeps the release calendar filled with what is coming to cinemas
        upcoming = len(tmdb_service.import_list(db, client, "upcoming", pages=2)[0])
    notified = notification_service.send_episode_notifications(db)
    premieres = notification_service.send_premiere_notifications(db)
    return {"series_refreshed": refreshed, "episodes_notified": notified,
            "upcoming_imported": upcoming, "premieres_notified": premieres}
