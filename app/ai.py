"""Minimal Google Gemini client: one prompt in, one JSON object out."""
import json
import logging
import time

import httpx

from app.config import settings

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
TIMEOUT = 30  # per model; the fallback gets its own 30 s
RETRY_STATUSES = {429, 500, 502, 503, 504}

log = logging.getLogger(__name__)


class AIUnavailable(Exception):
    """No key configured, the API failed, or the answer was not the JSON we asked for."""


def enabled():
    return bool(settings.gemini_api_key)


def _post(body):
    """Ask the main model; when it is overloaded (429/5xx) or too slow, try the fallback model."""
    models = list(dict.fromkeys(m for m in (settings.gemini_model, settings.gemini_fallback_model) if m))
    for i, model in enumerate(models):
        last = i == len(models) - 1
        if i:
            time.sleep(1)
        try:
            response = httpx.post(API_URL.format(model=model), json=body, timeout=TIMEOUT,
                                  headers={"x-goog-api-key": settings.gemini_api_key})
        except httpx.TimeoutException:
            log.warning("Gemini model %s timed out", model)
            if last:
                raise
            continue
        if last or response.status_code not in RETRY_STATUSES:
            return response
        log.warning("Gemini model %s busy (%s)", model, response.status_code)


def generate_json(system, prompt, schema, temperature=0.8):
    if not enabled():
        raise AIUnavailable("GEMINI_API_KEY is not set")
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": schema,
            "temperature": temperature,
        },
    }
    try:
        response = _post(body)
        response.raise_for_status()
        data = response.json()
        text = "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"])
        out = json.loads(text)
    except httpx.HTTPStatusError as exc:
        log.warning("Gemini returned %s: %s", exc.response.status_code, exc.response.text[:300])
        raise AIUnavailable(f"Gemini returned {exc.response.status_code}") from exc
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        log.warning("Gemini call failed: %r", exc)
        raise AIUnavailable("Gemini call failed") from exc
    if not isinstance(out, dict):
        raise AIUnavailable("Gemini did not return an object")
    return out
