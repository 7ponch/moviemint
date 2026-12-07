from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models import Collection, Credit, Episode, Follow, Movie, Person, Series, WatchProvider
from app.services import notification_service
from app.tmdb import TMDBClient, TMDBError, TMDBNotConfigured, image_url

MOVIE_LISTS = ("popular", "now_playing", "upcoming", "top_rated")
MAX_CAST = 10
MAX_PER_CREW_ROLE = 4
# TMDB crew job -> our role; the job itself is kept in Credit.character ("Novel", "Screenplay", ...)
CREW_JOBS = {
    "Director": "director",
    "Screenplay": "writer", "Writer": "writer", "Story": "writer", "Novel": "writer", "Author": "writer",
    "Original Story": "writer", "Characters": "writer", "Comic Book": "writer",
    "Original Music Composer": "composer", "Music": "composer",
    "Director of Photography": "cinematographer",
}
ROLE_DEPARTMENT = {"actor": "Acting", "director": "Directing", "writer": "Writing", "composer": "Sound",
                   "cinematographer": "Camera"}
MAX_SCENES = 12
MIN_YEAR, MAX_YEAR = 1888, 2100


def get_client():
    try:
        return TMDBClient()
    except TMDBNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))


def _parse_date(value):
    try:
        return date.fromisoformat(value) if value else None
    except ValueError:
        return None


def _trailer_url(videos):
    for video in (videos or {}).get("results", []):
        if video.get("site") == "YouTube" and video.get("type") == "Trailer":
            return f"https://www.youtube.com/watch?v={video['key']}"
    return None


def _scene_urls(images, main_backdrop):
    backdrops = sorted((images or {}).get("backdrops", []), key=lambda b: b.get("vote_count", 0), reverse=True)
    urls = []
    for item in backdrops:
        if item.get("file_path") and item["file_path"] != main_backdrop:
            urls.append(image_url(item["file_path"], "w1280"))
        if len(urls) == MAX_SCENES:
            break
    return urls


def _upsert_person(db, data, known_for):
    person = db.scalar(select(Person).where(Person.tmdb_id == data["id"]))
    if person is None:
        person = Person(tmdb_id=data["id"])
        db.add(person)
    person.name = (data.get("name") or "Unknown")[:200]
    person.profile_url = image_url(data.get("profile_path"), "w185")
    person.known_for = (data.get("known_for_department") or known_for)[:50]
    return person


def _sync_credits(db, movie, credits):
    wanted, per_role = [], {}
    for crew in credits.get("crew", []):
        role = CREW_JOBS.get(crew.get("job"))
        if role is None or per_role.get(role, 0) >= MAX_PER_CREW_ROLE:
            continue
        per_role[role] = per_role.get(role, 0) + 1
        wanted.append((crew, role, "" if role == "director" else crew["job"][:200], per_role[role]))
    for cast in sorted(credits.get("cast", []), key=lambda c: c.get("order", 0))[:MAX_CAST]:
        wanted.append((cast, "actor", (cast.get("character") or "")[:200], cast.get("order", 0)))

    existing = {(c.person_id, c.role) for c in db.scalars(select(Credit).where(Credit.movie_id == movie.id))}
    db.execute(delete(Credit).where(Credit.movie_id == movie.id))
    db.flush()

    added_person_ids, seen = {}, set()
    for data, role, character, position in wanted:
        person = _upsert_person(db, data, ROLE_DEPARTMENT[role])
        db.flush()
        if (person.id, role) in seen:
            continue
        seen.add((person.id, role))
        db.add(Credit(movie_id=movie.id, person_id=person.id, role=role, character=character, position=position))
        if (person.id, role) not in existing:
            added_person_ids[person.id] = None
    return list(added_person_ids)


def refresh_credits(db, client, movie):
    """Re-read a film's cast and crew from TMDB without notifying anyone (used to backfill new roles)."""
    _sync_credits(db, movie, client.movie_credits(movie.tmdb_id))
    db.commit()


PERSON_DETAILS_TTL = timedelta(days=30)


def refresh_person(db, client, person):
    """Biography, dates and birthplace from TMDB; translations for the languages the UI offers."""
    data = client.person(person.tmdb_id)
    person.biography = (data.get("biography") or "").strip()[:6000]
    person.birthday = _parse_date(data.get("birthday"))
    person.deathday = _parse_date(data.get("deathday"))
    person.place_of_birth = (data.get("place_of_birth") or "")[:200]
    person.popularity = data.get("popularity")
    if data.get("profile_path"):
        person.profile_url = image_url(data["profile_path"], "w185")
    if data.get("known_for_department"):
        person.known_for = data["known_for_department"][:50]
    bios = {}
    for item in ((data.get("translations") or {}).get("translations") or []):
        lang = item.get("iso_639_1")
        bio = ((item.get("data") or {}).get("biography") or "").strip()
        if lang in TRANSLATION_LANGS and bio and lang not in bios:
            bios[lang] = {"biography": bio[:6000]}
    person.translations = bios
    person.details_fetched_at = datetime.now(timezone.utc)
    db.commit()


def _sync_providers(db, movie, providers, region):
    db.execute(delete(WatchProvider).where(WatchProvider.movie_id == movie.id, WatchProvider.region == region))
    data = (providers or {}).get("results", {}).get(region)
    if not data:
        return
    seen = set()
    for kind in ("flatrate", "free", "ads", "rent", "buy"):
        for item in data.get(kind, []):
            key = (item["provider_name"][:100], kind)
            if key in seen:
                continue
            seen.add(key)
            db.add(WatchProvider(
                movie_id=movie.id,
                region=region,
                provider_name=key[0],
                kind=kind,
                logo_url=image_url(item.get("logo_path"), "w92"),
                link=data.get("link"),
            ))


TRANSLATION_LANGS = ("ru", "kk")
MAX_SIMILAR = 20


def _translations(data, title_key="title"):
    """TMDB translations block -> {"ru": {"title": ..., "overview": ...}, ...} for the languages the UI offers."""
    out = {}
    for item in ((data or {}).get("translations") or []):
        lang = item.get("iso_639_1")
        if lang not in TRANSLATION_LANGS:
            continue
        info = item.get("data") or {}
        title = (info.get(title_key) or info.get("name") or "").strip()[:200]
        overview = (info.get("overview") or "").strip()[:2000]
        if title or overview:
            current = out.get(lang, {})
            # a country-specific variant (ru-RU vs ru-UA) may only have one of the two fields
            out[lang] = {"title": current.get("title") or title, "overview": current.get("overview") or overview}
    return out


def _similar_ids(data):
    ids = []
    for block in ("recommendations", "similar"):
        for item in ((data.get(block) or {}).get("results") or []):
            if isinstance(item.get("id"), int) and item["id"] not in ids:
                ids.append(item["id"])
    return ids[:MAX_SIMILAR]


def _upsert_collection(db, client, info):
    if not info or not isinstance(info.get("id"), int):
        return None
    collection = db.scalar(select(Collection).where(Collection.tmdb_id == info["id"]))
    if collection is not None:
        return collection
    try:
        data = client.collection(info["id"])
    except TMDBError:
        data = info
    collection = Collection(
        tmdb_id=info["id"],
        name=(data.get("name") or info.get("name") or "Collection")[:200],
        overview=(data.get("overview") or "")[:2000],
        poster_url=image_url(data.get("poster_path") or info.get("poster_path")),
        backdrop_url=image_url(data.get("backdrop_path") or info.get("backdrop_path"), "w1280"),
        translations=_translations(data.get("translations"), "name"),
    )
    db.add(collection)
    db.flush()
    return collection


def import_movie(db, client, tmdb_id):
    try:
        data = client.movie(tmdb_id)
    except TMDBError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    release_date = _parse_date(data.get("release_date"))
    if release_date is None:
        raise HTTPException(status_code=422, detail="TMDB movie has no release date")
    title = (data.get("title") or data.get("original_title") or "").strip()[:100]
    if not title:
        raise HTTPException(status_code=422, detail="TMDB movie has no title")
    if not MIN_YEAR <= release_date.year <= MAX_YEAR:
        raise HTTPException(status_code=422, detail=f"Release year must be between {MIN_YEAR} and {MAX_YEAR}")

    movie = db.scalar(select(Movie).where(Movie.tmdb_id == tmdb_id))
    if movie is None:
        movie = db.scalar(select(Movie).where(
            func.lower(Movie.title) == title.lower(), Movie.year == release_date.year, Movie.tmdb_id.is_(None)
        ))
    if movie is None:
        movie = Movie(description="")
        db.add(movie)

    genres = data.get("genres") or []
    movie.tmdb_id = tmdb_id
    movie.title = title
    movie.year = release_date.year
    movie.release_date = release_date
    movie.genre = ((genres[0].get("name") if genres else None) or "Unknown")[:50]
    movie.description = (data.get("overview") or "")[:1000]
    movie.poster_url = image_url(data.get("poster_path")) or movie.poster_url
    movie.backdrop_url = image_url(data.get("backdrop_path"), "w1280") or movie.backdrop_url
    movie.trailer_url = _trailer_url(data.get("videos")) or movie.trailer_url
    movie.scene_urls = _scene_urls(data.get("images"), data.get("backdrop_path")) or movie.scene_urls or []
    movie.tmdb_rating = data.get("vote_average")
    movie.tmdb_vote_count = data.get("vote_count")
    movie.runtime = data.get("runtime") or movie.runtime
    movie.similar_tmdb_ids = _similar_ids(data) or movie.similar_tmdb_ids or []
    movie.translations = _translations(data.get("translations")) or movie.translations or {}
    collection = _upsert_collection(db, client, data.get("belongs_to_collection"))
    if collection is not None:
        movie.collection_id = collection.id
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A different movie with this title and year already exists")

    added_person_ids = _sync_credits(db, movie, data.get("credits") or {})
    _sync_providers(db, movie, data.get("watch/providers"), client.region)
    db.flush()
    notification_service.on_movie_credits(db, movie, added_person_ids)
    db.commit()
    return movie


def import_list(db, client, name, pages=1):
    if name not in MOVIE_LISTS:
        raise HTTPException(status_code=422, detail=f"List must be one of {', '.join(MOVIE_LISTS)}")
    imported, failed, seen = [], [], set()
    for page in range(1, pages + 1):
        try:
            results = client.movie_list(name, page).get("results", [])
        except TMDBError as exc:
            failed.append({"tmdb_id": None, "page": page, "detail": str(exc)})
            break
        for item in results:
            if item["id"] in seen:
                continue
            seen.add(item["id"])
            try:
                imported.append(import_movie(db, client, item["id"]))
            except HTTPException as exc:
                db.rollback()
                failed.append({"tmdb_id": item["id"], "page": page, "detail": exc.detail})
    return imported, failed


def search(db, client, query):
    try:
        results = client.search_movies(query).get("results", [])
    except TMDBError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    ids = [r["id"] for r in results]
    in_catalog = dict(db.execute(select(Movie.tmdb_id, Movie.id).where(Movie.tmdb_id.in_(ids))).all()) if ids else {}
    return [
        {
            "tmdb_id": r["id"],
            "title": r.get("title") or r.get("original_title") or "",
            "release_date": _parse_date(r.get("release_date")),
            "poster_url": image_url(r.get("poster_path"), "w185"),
            "movie_id": in_catalog.get(r["id"]),
        }
        for r in results
    ]


def refresh_providers(db, client):
    count = 0
    for movie in db.scalars(select(Movie).where(Movie.tmdb_id.is_not(None))).all():
        try:
            data = client.movie(movie.tmdb_id)
        except TMDBError:
            continue
        _sync_providers(db, movie, data.get("watch/providers"), client.region)
        db.commit()
        count += 1
    return count


def refresh_votes(db, client):
    from app.services import movie_service

    count = 0
    for movie in db.scalars(select(Movie).where(Movie.tmdb_id.is_not(None)).order_by(Movie.id)).all():
        try:
            data = client.movie_basic(movie.tmdb_id)
        except TMDBError:
            continue
        movie.tmdb_rating = data.get("vote_average")
        movie.tmdb_vote_count = data.get("vote_count")
        if movie.reviews_count:
            movie_service.recalculate_rating(db, movie.id)
        db.commit()
        count += 1
    return count


def import_series(db, client, tmdb_id):
    try:
        data = client.tv(tmdb_id)
    except TMDBError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    title = (data.get("name") or data.get("original_name") or "").strip()[:200]
    if not title:
        raise HTTPException(status_code=422, detail="TMDB series has no title")

    series = db.scalar(select(Series).where(Series.tmdb_id == tmdb_id))
    is_new = series is None
    if is_new:
        series = Series(tmdb_id=tmdb_id)
        db.add(series)
    genres = data.get("genres") or []
    series.title = title
    series.first_air_date = _parse_date(data.get("first_air_date"))
    series.genre = ((genres[0].get("name") if genres else None) or "")[:50]
    series.description = (data.get("overview") or "")[:1000]
    series.poster_url = image_url(data.get("poster_path")) or series.poster_url
    series.backdrop_url = image_url(data.get("backdrop_path"), "w1280") or series.backdrop_url
    series.status = (data.get("status") or "")[:50]
    series.tmdb_rating = data.get("vote_average")
    series.translations = _translations(data.get("translations"), "name") or series.translations or {}
    db.flush()

    today = date.today()
    existing = {(e.season, e.number): e for e in db.scalars(select(Episode).where(Episode.series_id == series.id))}
    for season in data.get("seasons") or []:
        number = season.get("season_number")
        if not number:
            continue
        try:
            episodes = client.tv_season(tmdb_id, number).get("episodes", [])
        except TMDBError:
            continue
        for ep in episodes:
            key = (number, ep.get("episode_number"))
            if key[1] is None:
                continue
            air_date = _parse_date(ep.get("air_date"))
            episode = existing.get(key)
            if episode is None:
                episode = Episode(series_id=series.id, season=key[0], number=key[1])
                # Already-aired episodes are history, not news: everything aired on first import,
                # and anything older than a day that shows up later (back-catalog seasons, retried fetches).
                episode.notified = air_date is not None and (
                    air_date < today - timedelta(days=1) or (is_new and air_date <= today)
                )
                db.add(episode)
                existing[key] = episode
            episode.title = (ep.get("name") or "")[:200]
            episode.air_date = air_date
    db.commit()
    return series


def search_series(db, client, query):
    try:
        results = client.search_tv(query).get("results", [])
    except TMDBError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    ids = [r["id"] for r in results]
    in_catalog = dict(db.execute(select(Series.tmdb_id, Series.id).where(Series.tmdb_id.in_(ids))).all()) if ids else {}
    return [
        {
            "tmdb_id": r["id"],
            "title": r.get("name") or r.get("original_name") or "",
            "release_date": _parse_date(r.get("first_air_date")),
            "poster_url": image_url(r.get("poster_path"), "w185"),
            "series_id": in_catalog.get(r["id"]),
        }
        for r in results
    ]


def refresh_followed_series(db, client):
    tmdb_ids = db.scalars(
        select(Series.tmdb_id).join(Follow, Follow.series_id == Series.id).where(Series.tmdb_id.is_not(None)).distinct()
    ).all()
    refreshed = 0
    for tmdb_id in tmdb_ids:
        try:
            import_series(db, client, tmdb_id)
            refreshed += 1
        except HTTPException:
            db.rollback()
    return refreshed
