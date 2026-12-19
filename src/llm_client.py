"""One function to call an LLM (Gemini or Groq), with disk cache, delay and retry.

Every response is cached in cache/<hash>.json, keyed by model name + temperature + prompt
(the prompt already contains the document), so re-running an experiment costs no API calls
and gives the same answer. Between real API calls we wait LLM_DELAY_SECONDS to respect the
free-tier rate limits, and on errors (e.g. HTTP 429) we wait (the server's retryDelay or a
growing backoff) and retry.
"""
import hashlib
import json
import logging
import os
import re
import time

from src import config

log = logging.getLogger(__name__)
MAX_WAIT_HOURS = float(os.getenv("LLM_MAX_WAIT_HOURS", "48"))  # total waiting before a call gives up
_last_call = 0.0
last_latency = 0.0  # seconds the API took for the latest answer (also restored from cache)


def _cache_path(model: str, prompt: str, temperature: float):
    key = hashlib.sha256(f"{model}\n{temperature}\n{prompt}".encode("utf-8")).hexdigest()
    return config.CACHE_DIR / f"{key}.json"


def _call_gemini(prompt: str, temperature: float) -> str:
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=config.GEMINI_API_KEY)
    reply = client.models.generate_content(
        model=config.GEMINI_MODEL, contents=prompt,
        config=types.GenerateContentConfig(temperature=temperature))
    return reply.text or ""


def _call_groq(prompt: str, temperature: float) -> str:
    from groq import Groq
    client = Groq(api_key=config.GROQ_API_KEY)
    reply = client.chat.completions.create(
        model=config.GROQ_MODEL, temperature=temperature,
        messages=[{"role": "user", "content": prompt}])
    return reply.choices[0].message.content or ""


PROVIDERS = {"gemini": (_call_gemini, lambda: config.GEMINI_MODEL),
             "groq": (_call_groq, lambda: config.GROQ_MODEL)}


def _server_delay(error: Exception) -> float | None:
    """Seconds the API asks us to wait (Gemini puts retryDelay: '123s' in 429 errors)."""
    match = re.search(r"retryDelay'?\"?:\s*'?\"?(\d+(?:\.\d+)?)s", str(error))
    return float(match.group(1)) if match else None


def with_retry(fn, label: str, max_wait_s: float | None = None):
    """Run fn() after the free-tier delay. On errors (429 / 5xx / network) wait and try again:
    the server's own retryDelay when it gives one (e.g. a daily quota resets in ~23 h), otherwise
    exponential backoff 10 s, 20 s, ... capped at 10 min. Gives up only after MAX_WAIT_HOURS of
    waiting, so long unattended runs survive quota resets instead of crashing. max_wait_s replaces
    that limit for one call (the website chat must answer quickly)."""
    global _last_call
    limit = MAX_WAIT_HOURS * 3600 if max_wait_s is None else max_wait_s
    waited, attempt = 0.0, 0
    while True:
        attempt += 1
        wait = config.LLM_DELAY_SECONDS - (time.time() - _last_call)
        if wait > 0:
            time.sleep(wait)
        _last_call = time.time()
        try:
            return fn()
        except Exception as error:
            if "INVALID_ARGUMENT" in str(error) or "400" in str(error)[:5]:
                raise  # a bad request will not succeed by waiting
            backoff = _server_delay(error) or min(10 * 2 ** (attempt - 1), 600)
            backoff += 5
            if waited + backoff > limit:
                raise
            log.warning("%s call failed (%s: %s); retry %d in %ds",
                        label, type(error).__name__, str(error)[:120], attempt, backoff)
            time.sleep(backoff)
            waited += backoff


def generate(prompt: str, provider: str = "gemini", temperature: float = config.LLM_TEMPERATURE,
             max_wait_s: float | None = None) -> str:
    """Return the model's text reply to `prompt`, using the cache when possible. max_wait_s: see with_retry."""
    global last_latency
    call, model_name = PROVIDERS[provider]
    path = _cache_path(model_name(), prompt, temperature)
    if path.exists():
        cached = json.loads(path.read_text(encoding="utf-8"))
        last_latency = cached.get("latency_s", 0.0)
        return cached["response"]

    started = {}

    def timed_call() -> str:  # time only the successful API call, not waits or retries
        started["t"] = time.time()
        return call(prompt, temperature)

    text = with_retry(timed_call, provider, max_wait_s)
    last_latency = round(time.time() - started["t"], 2)

    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"model": model_name(), "temperature": temperature,
                                "prompt": prompt, "response": text, "latency_s": last_latency}, ensure_ascii=False), encoding="utf-8")
    return text
