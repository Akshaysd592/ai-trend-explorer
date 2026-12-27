from collections import OrderedDict
import hashlib
import threading
import time
from typing import Any


class TTLCache:
    """Bounded in-memory LRU+TTL cache to absorb repeated analytics and chat queries."""

    def __init__(self, max_entries: int = 512, default_ttl_seconds: float = 300.0) -> None:
        self._max_entries = max_entries
        self._default_ttl = default_ttl_seconds
        self._lock = threading.Lock()
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            item = self._store.get(key)
            if item is None:
                return None
            expires_at, value = item
            if now >= expires_at:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return value

    def set(self, key: str, value: Any, ttl_seconds: float | None = None) -> None:
        ttl = self._default_ttl if ttl_seconds is None else ttl_seconds
        expires_at = time.monotonic() + ttl
        with self._lock:
            if key in self._store:
                self._store.move_to_end(key)
            self._store[key] = (expires_at, value)
            while len(self._store) > self._max_entries:
                self._store.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


def make_cache_key(*parts: Any) -> str:
    raw = "|".join(str(p).strip().lower() for p in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


analytics_cache = TTLCache(max_entries=256, default_ttl_seconds=300.0)
chat_cache = TTLCache(max_entries=512, default_ttl_seconds=300.0)
