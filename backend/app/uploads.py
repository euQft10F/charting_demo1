"""Uploaded Indices, each private to its Owner; kept in memory, so a restart loses them."""

import secrets
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache
from threading import Lock

import pandas as pd


def quoted(names: Iterable[str]) -> str:
    """Names as a message lists them."""
    return ", ".join(f"“{n}”" for n in names)


class NameTaken(ValueError):
    """An upload uses names that its Owner can't have."""

    def __init__(self, names: list[str]) -> None:
        super().__init__(f"There is already an Index named {quoted(names)}.")


# Keep in step with nameKey in frontend/src/lib/upload-draft.ts.
def name_key(name: str) -> str:
    """Names that differ only in case or surrounding spaces count as the same."""
    return name.strip().lower()


@dataclass(frozen=True)
class Upload:
    """A stored Index: its Levels in date order, and its revision.

    The revision is never given to another upload, so it tells apart the data a name has stood for,
    across a deletion and a restart of the backend.
    """

    levels: pd.Series
    revision: str


class UploadStore:
    def __init__(self) -> None:
        self._by_owner: dict[str, dict[str, Upload]] = {}
        # Endpoints run on a pool of threads.
        self._lock = Lock()

    def get(self, owner: str) -> dict[str, Upload]:
        """The Owner's Indices by name, in the order uploaded."""
        with self._lock:
            return dict(self._by_owner.get(owner, {}))

    def add(
        self, owner: str, new: dict[str, pd.Series], reserved: Iterable[str]
    ) -> dict[str, Upload]:
        """Stores all of `new`, each one's Levels in date order, or none when a name is `reserved`
        or already the Owner's. Gives what was stored."""
        with self._lock:
            owned = self._by_owner.get(owner, {})
            taken = {name_key(n) for n in [*reserved, *owned]}
            clashes = [n for n in new if name_key(n) in taken]
            if clashes:
                raise NameTaken(clashes)
            added = {n: Upload(levels, secrets.token_urlsafe(8)) for n, levels in new.items()}
            self._by_owner[owner] = owned | added
            return added

    def delete(self, owner: str, name: str) -> bool:
        """Removes the Owner's Index of exactly this name; False when they have none."""
        with self._lock:
            owned = self._by_owner.get(owner, {})
            if name not in owned:
                return False
            del owned[name]
            if not owned:
                del self._by_owner[owner]
            return True


@cache
def get_upload_store() -> UploadStore:
    """FastAPI dependency: the one store of the process."""
    return UploadStore()
