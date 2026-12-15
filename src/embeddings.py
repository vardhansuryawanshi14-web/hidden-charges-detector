"""Gemini embeddings (gemini-embedding-001, 768 dims) with a disk cache in cache/embeddings/.

Each text's vector is cached under a hash of model + dimensions + task + text, so re-running
an experiment never re-embeds the same chunk. Calls go through llm_client.with_retry
(free-tier delay + backoff). Local sentence-transformers models (E4) can be added here later.
"""
import hashlib
import json

from src import config
from src.llm_client import with_retry

BATCH = 20  # texts per API call


def _cache_path(text: str, task: str):
    key = f"{config.GEMINI_EMBED_MODEL}\n{config.GEMINI_EMBED_DIM}\n{task}\n{text}"
    return config.CACHE_DIR / "embeddings" / f"{hashlib.sha256(key.encode('utf-8')).hexdigest()}.json"


def embed(texts: list[str], task: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
    """One vector per text. task: RETRIEVAL_DOCUMENT for chunks, RETRIEVAL_QUERY for queries."""
    out: list = [None] * len(texts)
    todo = []
    for i, t in enumerate(texts):
        path = _cache_path(t, task)
        if path.exists():
            out[i] = json.loads(path.read_text(encoding="utf-8"))
        else:
            todo.append(i)
    if not todo:
        return out

    from google import genai
    from google.genai import types
    client = genai.Client(api_key=config.GEMINI_API_KEY)
    settings = types.EmbedContentConfig(task_type=task, output_dimensionality=config.GEMINI_EMBED_DIM)
    (config.CACHE_DIR / "embeddings").mkdir(parents=True, exist_ok=True)
    for start in range(0, len(todo), BATCH):
        batch = todo[start:start + BATCH]
        result = with_retry(lambda: client.models.embed_content(
            model=config.GEMINI_EMBED_MODEL, contents=[texts[i] for i in batch], config=settings), "gemini-embed")
        for i, emb in zip(batch, result.embeddings):
            out[i] = list(emb.values)
            _cache_path(texts[i], task).write_text(json.dumps(out[i]), encoding="utf-8")
    return out
