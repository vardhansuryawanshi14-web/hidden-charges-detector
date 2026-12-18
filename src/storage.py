"""Supabase Storage helpers (upload / delete a file) through the Storage REST API.

Uses the service-role key, so call these only from backend/research code, never the frontend.
"""
import httpx

from src import config


def _url(bucket: str, path: str) -> str:
    return f"{config.SUPABASE_URL}/storage/v1/object/{bucket}/{path}"


def _headers() -> dict:
    key = config.SUPABASE_SERVICE_ROLE_KEY
    return {"apikey": key, "Authorization": f"Bearer {key}"}


def upload(bucket: str, path: str, data: bytes, content_type: str = "application/pdf") -> None:
    """Store bytes at bucket/path (replaces an existing file). Raises httpx.HTTPStatusError on failure."""
    response = httpx.post(_url(bucket, path), content=data, timeout=60,
                          headers={**_headers(), "Content-Type": content_type, "x-upsert": "true"})
    response.raise_for_status()


def delete(bucket: str, path: str) -> None:
    """Remove bucket/path; a missing file is not an error."""
    # The bulk endpoint answers 200 even when the file is already gone.
    response = httpx.request("DELETE", f"{config.SUPABASE_URL}/storage/v1/object/{bucket}",
                             json={"prefixes": [path]}, headers=_headers(), timeout=30)
    response.raise_for_status()


def exists(bucket: str, path: str) -> bool:
    return httpx.head(_url(bucket, path), headers=_headers(), timeout=30).status_code == 200


def download(bucket: str, path: str) -> bytes:
    """The file's bytes. Raises httpx.HTTPStatusError if it cannot be read."""
    response = httpx.get(_url(bucket, path), headers=_headers(), timeout=60)
    response.raise_for_status()
    return response.content
