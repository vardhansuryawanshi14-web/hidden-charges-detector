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


def generate(prompt: str, provider: str = "gemini", temperature: float = config.LLM_TEMPERATURE) -> str:
    """Return the model's text reply to `prompt`, using the cache when possible."""
    global _last_call, last_latency
    call, model_name = PROVIDERS[provider]
    path = _cache_path(model_name(), prompt, temperature)
    if path.exists():
        cached = json.loads(path.read_text(encoding="utf-8"))
        last_latency = cached.get("latency_s", 0.0)
        return cached["response"]

    for attempt in range(1, MAX_TRIES + 1):
        wait = config.LLM_DELAY_SECONDS - (time.time() - _last_call)
        if wait > 0:
            time.sleep(wait)
        _last_call = time.time()
        try:
            started = time.time()
            text = call(prompt, temperature)
            last_latency = round(time.time() - started, 2)
            break
        except Exception as error:  # 429 / 5xx / network: back off and retry
            if attempt == MAX_TRIES:
                raise
            backoff = 10 * 2 ** (attempt - 1)
            log.warning("%s call failed (%s: %s); retry %d in %ds",
                        provider, type(error).__name__, str(error)[:120], attempt, backoff)
            time.sleep(backoff)

    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"model": model_name(), "temperature": temperature,
                                "prompt": prompt, "response": text, "latency_s": last_latency}, ensure_ascii=False), encoding="utf-8")
    return text
