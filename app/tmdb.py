import httpx

from app.config import settings

API_URL = "https://api.themoviedb.org/3"
IMAGE_URL = "https://image.tmdb.org/t/p"


class TMDBError(Exception):
    pass


class TMDBNotConfigured(TMDBError):
    pass


def image_url(path, size="w500"):
    return f"{IMAGE_URL}/{size}{path}" if path else None


class TMDBClient:
    def __init__(self, api_key=None, language=None, region=None, http=None):
        api_key = api_key or settings.tmdb_api_key
        if not api_key:
            raise TMDBNotConfigured("TMDB_API_KEY is not set")
        self.language = language or settings.tmdb_language
        self.region = region or settings.tmdb_region
        headers, self._key_param = {}, {}
        if api_key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {api_key}"
        else:
            self._key_param = {"api_key": api_key}
        self.http = http or httpx.Client(base_url=API_URL, headers=headers, timeout=15)

    def _get(self, path, **params):
        params = {"language": self.language, **self._key_param, **params}
        try:
            response = self.http.get(path, params=params)
        except httpx.HTTPError as exc:
            raise TMDBError(f"TMDB request failed: {exc}") from exc
        if response.status_code == 404:
            raise TMDBError("Not found on TMDB")
        if response.status_code != 200:
            raise TMDBError(f"TMDB returned {response.status_code}")
        return response.json()

    def movie(self, tmdb_id):
        return self._get(f"/movie/{tmdb_id}",
                         append_to_response="credits,videos,watch/providers,images,recommendations,similar,translations",
                         include_image_language="null")

    def movie_basic(self, tmdb_id):
        return self._get(f"/movie/{tmdb_id}")

    def movie_credits(self, tmdb_id):
        return self._get(f"/movie/{tmdb_id}/credits")

    def person(self, tmdb_id):
        return self._get(f"/person/{tmdb_id}", append_to_response="translations")

    def collection(self, tmdb_id):
        return self._get(f"/collection/{tmdb_id}", append_to_response="translations")

    def movie_list(self, name, page=1):
        return self._get(f"/movie/{name}", page=page, region=self.region)

    def search_movies(self, query, page=1):
        return self._get("/search/movie", query=query, page=page)

    def tv(self, tmdb_id):
        return self._get(f"/tv/{tmdb_id}", append_to_response="credits,translations")

    def tv_season(self, tmdb_id, season_number):
        return self._get(f"/tv/{tmdb_id}/season/{season_number}")

    def search_tv(self, query, page=1):
        return self._get("/search/tv", query=query, page=page)
