from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app import scheduler
from app.config import settings
from app.database import engine
from app.routers import admin, auth, community, discover, home, users, movies, people, playlists, reviews, social, suggestions, taste, watch, watchlist



@asynccontextmanager
async def lifespan(app):
    if settings.run_scheduler:
        scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(title="MovieMint", lifespan=lifespan)

CONTENT_SECURITY_POLICY = "; ".join([
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "frame-src https://www.youtube-nocookie.com",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}
# Swagger / ReDoc load their scripts from a CDN, so they keep the other headers but not the CSP
DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    if not request.url.path.startswith(DOCS_PATHS):
        response.headers.setdefault("Content-Security-Policy", CONTENT_SECURITY_POLICY)
    if request.url.path.startswith(("/auth", "/me", "/admin")):
        response.headers.setdefault("Cache-Control", "no-store")
    return response



@app.get("/healthz", include_in_schema=False)
def healthz():
    """For the host's health check: the app is up and the database answers."""
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"ok": True}


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(discover.router)
app.include_router(movies.router)
app.include_router(watchlist.router)
app.include_router(reviews.router)
app.include_router(people.router)
app.include_router(admin.router)
app.include_router(home.router)
app.include_router(suggestions.router)
app.include_router(playlists.router)
app.include_router(watch.router)
app.include_router(social.router)
app.include_router(community.router)
app.include_router(taste.router)

class FrontendFiles(StaticFiles):
    """Static frontend that browsers always revalidate (cheap 304 via ETag), so updates show up at once."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


app.mount("/", FrontendFiles(directory="frontend", html=True), name="frontend")