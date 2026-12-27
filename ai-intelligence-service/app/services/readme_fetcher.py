import logging
import re
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_MARKDOWN_IMAGE_RE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
_MARKDOWN_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")


def build_raw_readme_url(source: str, repository_url: str | None) -> str | None:
    """Resolve raw README.md / model card URL from a GitHub or Hugging Face URL."""
    if not repository_url:
        return None
    parsed = urlparse(repository_url.strip())
    path_parts = [p for p in parsed.path.strip("/").split("/") if p]
    if not path_parts:
        return None

    source_upper = (source or "").upper()
    if source_upper == "GITHUB" or "github.com" in parsed.netloc.lower():
        if len(path_parts) < 2:
            return None
        owner, repo = path_parts[0], path_parts[1].removesuffix(".git")
        return f"https://raw.githubusercontent.com/{owner}/{repo}/HEAD/README.md"

    if source_upper == "HUGGING_FACE" or "huggingface.co" in parsed.netloc.lower():
        model_id = "/".join(path_parts[:2]) if len(path_parts) >= 2 else path_parts[0]
        return f"https://huggingface.co/{model_id}/raw/main/README.md"

    return None


def clean_markdown_text(raw_text: str, max_chars: int = 4000) -> str:
    """Strip badges, HTML tags, and noisy markdown formatting before chunking."""
    text = _MARKDOWN_IMAGE_RE.sub(" ", raw_text)
    text = _MARKDOWN_LINK_RE.sub(r"\1", text)
    text = _HTML_TAG_RE.sub(" ", text)
    text = re.sub(r"[#*`>|~_-]{2,}", " ", text)
    normalized = " ".join(text.split())
    if len(normalized) > max_chars:
        return normalized[:max_chars].rsplit(" ", 1)[0]
    return normalized


async def fetch_readme_text(
    source: str,
    repository_url: str | None,
    max_chars: int = 4000,
    timeout: float = 8.0,
) -> str | None:
    """Fetch and clean README/model card text; returns None on 404 or network errors."""
    raw_url = build_raw_readme_url(source, repository_url)
    if not raw_url:
        return None

    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            resp = await client.get(raw_url)
            if resp.status_code != 200 or not resp.text:
                return None
            cleaned = clean_markdown_text(resp.text, max_chars=max_chars)
            return cleaned if len(cleaned) >= 80 else None
    except Exception as exc:
        logger.debug("README fetch skipped for %s (%s: %s)", repository_url, type(exc).__name__, exc)
        return None
