# MovieMint

FastAPI backend with PostgreSQL (SQLAlchemy + Alembic) and JWT authentication.

## Run locally

```bash
# 1. PostgreSQL (or use your own server)
docker compose up -d

# 2. Python environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

# 3. Configuration
cp .env.example .env            # edit DATABASE_URL, set a real SECRET_KEY

# 4. Create the tables from migrations
alembic upgrade head

# 5. Start the API
uvicorn app.main:app --reload

# 6. (optional) make an existing user an admin
python -m app.create_admin <username>            # --revoke to undo
```

Swagger UI: http://127.0.0.1:8000/docs

Deploying for free (Neon + Render): see [DEPLOY.md](DEPLOY.md).

## Project structure

- `app/routers` - HTTP endpoints
- `app/schemas` - Pydantic request/response validation
- `app/services` - business logic
- `app/models` - SQLAlchemy tables
- `app/security.py` - bcrypt password hashing, JWT creation and validation
- `app/dependencies.py` - `get_current_user` and `require_admin` dependencies
- `app/database.py`, `app/config.py` - engine, sessions, settings from environment
- `app/tmdb.py`, `app/tmdb_import.py` - TMDB client and import CLI
- `app/jobs.py` - daily background job CLI
- `tests` - pytest suite
- `alembic/versions` - migrations

## Authentication

1. `POST /auth/register` - `{username, email, password}`. Username and email are unique (case-insensitive); the password needs 8+ characters and a digit and is stored as a bcrypt hash.
2. `POST /auth/login` - `{username, password}` returns `{access_token, token_type: "bearer"}`. The token is a JWT (HS256) signed with `SECRET_KEY` and expires after `ACCESS_TOKEN_EXPIRE_MINUTES`.
3. Send `Authorization: Bearer <token>` on protected requests. In Swagger use the **Authorize** button.

Missing, malformed, expired or forged tokens return **401**. Authenticated users without permission get **403**.

## Authorization

Every user has a role: `user` (default) or `admin`. Roles cannot be set through the API; use `python -m app.create_admin`.

| Action | Anonymous | User | Admin |
|---|---|---|---|
| Browse movies and reviews | yes | yes | yes |
| Create / edit / delete movies | - | - | yes |
| Random movie, watchlist, write reviews | - | yes | yes |
| Edit a review | - | own only | own only |
| Delete a review | - | own only | any |
| Watchlist | - | own only | own only |
| Edit / delete account (`/me`) | - | self | self |

## Movie data from TMDB

Set `TMDB_API_KEY` in `.env` (a v3 API key or a v4 read access token from https://www.themoviedb.org/settings/api).
`TMDB_REGION` (default `US`) picks the country for where-to-watch data. The site must show the TMDB attribution (it is in the home page footer).

```bash
python -m app.tmdb_import movie 438631 603          # import movies by TMDB id (credits, trailer, providers)
python -m app.tmdb_import list popular --pages 2    # popular | now_playing | upcoming | top_rated
python -m app.tmdb_import tv 95396                  # import a series with all episodes
python -m app.tmdb_import providers                 # refresh where-to-watch for all TMDB movies
```

Admins can do the same from `admin.html`.

## Daily job

```bash
python -m app.jobs daily
```

Refreshes followed series from TMDB and sends "new episode" notifications. Run it once a day (Windows Task Scheduler or cron),
or set `RUN_SCHEDULER=true` to have the web process run it on the first check of each day (used on hosts without cron).

## Levels

Users earn XP (`app/levels.py`): watched +10, review +20, long review (200+ chars) +10, first review of a movie +15, daily visit +5, playlist like +5, approved movie suggestion +30. Hidden gems pay x1.5 for watching and reviewing. Removing the action takes the XP back.
XP to reach level L is `25 * L * (L - 1)`. Ranks: Viewer (1), Movie buff (5), Critic (10), Cinephile (20), Legend (35).
Unlocks: playlists (3), avatar (5), suggest movies (10), dubbing studios and dubs (15), featured reviews on the home page (20). Admins bypass level checks.

## Main features

- `GET /home`: best new, hidden gems, new releases, popular this month, praised / criticized / featured reviews, top playlists
- Playlists (`/playlists`), likes, ordering, notes
- Where to watch (`/movies/{id}/watch`): streaming providers per region, free public-domain stream, dubbing studios and dubs
- Series and episodes (`/series`), follows for people, series and dubbing studios
- Notifications (`/me/notifications`): new film of a followed person, new dub from a followed studio, new episode of a followed series, level up

## Settings and discovery

- `GET/PATCH /me/settings`: theme (dark, light, system), accent colour, reduce motion, favourite genres, recommendation filters, per-kind notification switches, "show what I'm watching", where-to-watch region
- `POST /me/password`: changes the password, signs out every other session and returns a new token
- `GET /me/recommendations`, `GET /movies/trending?days=&genre=`, `GET /genres`, `GET /search?q=`
- `GET /movies/watching?ids=1,2`: how many people have each movie in their watchlist, with up to 3 recent public faces

## Frontend

Plain HTML + ES modules in `frontend/`, served by FastAPI at `/`. `style.css` holds the design system (dark indigo default, light theme, six accent colours). Pages: home, movies, movie, series, playlists, playlist, watchlist, search, person, studios, user, leaderboard, notifications, profile, settings, admin, login, register.

## Tests

```bash
pytest
```

Tests run against a separate PostgreSQL database (`<your db>_test`, or `TEST_DATABASE_URL`). It is created automatically, migrated with Alembic and wiped on every run.

## Migrations

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
alembic downgrade -1
```

## Data model

- `users` 1 - N `reviews`, `watchlist_items`; `users.role` is `user` or `admin`
- `movies` 1 - N `reviews`, `watchlist_items`
- `reviews` and `watchlist_items`: unique per (user, movie)
- Foreign keys use `ON DELETE CASCADE`
