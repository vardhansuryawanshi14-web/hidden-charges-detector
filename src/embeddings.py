"""Gemini embeddings (gemini-embedding-001, 768 dims) with a disk cache in cache/embeddings/.

Each text's vector is cached under a hash of model + dimensions + task + text, so re-running
an experiment never re-embeds the same chunk. Calls go through llm_client.with_retry
(free-tier delay + backoff).

embed_bge(): local BAAI/bge-small-en-v1.5 (384 dims, sentence-transformers, GPU if available),
used for E3 because the Gemini free tier allows only 1,000 embeddings per day. Local and
deterministic, so it is not cached; queries get bge's recommended retrieval instruction.
"""
import hashlib
import json

from src import config
from src.llm_client import with_retry

BATCH = 100  # texts per API call (the API maximum)
BGE_MODEL = "BAAI/bge-small-en-v1.5"
BGE_QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
_bge = None


def embed_bge(texts: list[str], query: bool = False) -> list[list[float]]:
    """Local bge-small embeddings (normalised, 384 dims)."""
    global _bge
    if _bge is None:
        import torch
        from sentence_transformers import SentenceTransformer
        _bge = SentenceTransformer(BGE_MODEL, device="cuda" if torch.cuda.is_available() else "cpu")
    inputs = [BGE_QUERY_PREFIX + t for t in texts] if query else texts
    return _bge.encode(inputs, batch_size=32, normalize_embeddings=True).tolist()


def _cache_path(text: str, task: str):
    key = f"{config.GEMINI_EMBED_MODEL}\n{config.GEMINI_EMBED_DIM}\n{task}\n{text}"
    return config.CACHE_DIR / "embeddings" / f"{hashlib.sha256(key.encode('utf-8')).hexdigest()}.json"


def embed(texts: list[str], task: str = "RETRIEVAL_DOCUMENT", max_wait_s: float | None = None) -> list[list[float]]:
    """One vector per text. task: RETRIEVAL_DOCUMENT for chunks, RETRIEVAL_QUERY for queries.
    max_wait_s: see llm_client.with_retry."""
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
            model=config.GEMINI_EMBED_MODEL, contents=[texts[i] for i in batch], config=settings), "gemini-embed",
            max_wait_s)
        for i, emb in zip(batch, result.embeddings):
            out[i] = list(emb.values)
            _cache_path(texts[i], task).write_text(json.dumps(out[i]), encoding="utf-8")
    return out
