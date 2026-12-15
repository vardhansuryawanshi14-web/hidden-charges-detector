"""One function to call an LLM (Gemini or Groq), with disk cache, delay and retry.

Every response is cached in cache/<hash>.json, keyed by model name + temperature + prompt
(the prompt already contains the document), so re-running an experiment costs no API calls
and gives the same answer. Between real API calls we wait LLM_DELAY_SECONDS to respect the
free-tier rate limits, and on errors (e.g. HTTP 429) we retry with growing waits.
"""
import hashlib
import json
import logging
import time

from src import config

log = logging.getLogger(__name__)
MAX_TRIES = 5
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


def with_retry(fn, label: str):
    """Run fn() after the free-tier delay; on errors (429 / 5xx / network) retry with growing waits."""
    global _last_call
    for attempt in range(1, MAX_TRIES + 1):
        wait = config.LLM_DELAY_SECONDS - (time.time() - _last_call)
        if wait > 0:
            time.sleep(wait)
        _last_call = time.time()
        try:
            return fn()
        except Exception as error:
            if attempt == MAX_TRIES:
                raise
            backoff = 10 * 2 ** (attempt - 1)
            log.warning("%s call failed (%s: %s); retry %d in %ds",
                        label, type(error).__name__, str(error)[:120], attempt, backoff)
            time.sleep(backoff)


def generate(prompt: str, provider: str = "gemini", temperature: float = config.LLM_TEMPERATURE) -> str:
    """Return the model's text reply to `prompt`, using the cache when possible."""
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

    text = with_retry(timed_call, provider)
    last_latency = round(time.time() - started["t"], 2)

    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"model": model_name(), "temperature": temperature,
                                "prompt": prompt, "response": text, "latency_s": last_latency}, ensure_ascii=False), encoding="utf-8")
    return text
