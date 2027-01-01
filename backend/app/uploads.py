"""Uploaded Indices, each private to its Owner; kept in memory, so a restart loses them."""

import secrets
from collections import OrderedDict
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache
from threading import Lock

import pandas as pd

# Keep in step with MAX_UPLOADS_PER_OWNER in frontend/src/lib/upload-draft.ts.
MAX_UPLOADS_PER_OWNER = 10
# The most Owners with uploads at once, so that memory has a ceiling.
MAX_OWNERS = 50


def quoted(names: Iterable[str]) -> str:
    """Names as a message lists them."""
    return ", ".join(f"“{n}”" for n in names)


class UploadRefused(ValueError):
    """An upload that its Owner's other Indices don't allow."""


class NameTaken(UploadRefused):
    """An upload uses names that its Owner can't have."""

    def __init__(self, names: list[str]) -> None:
        super().__init__(f"There is already an Index named {quoted(names)}.")


class TooManyUploads(UploadRefused):
    """An upload would take its Owner over the limit."""

    def __init__(self, owned: int, new: int) -> None:
        limit = MAX_UPLOADS_PER_OWNER
        if owned >= limit:
            message = f"You already have {owned} uploaded Indices, the most you can keep."
        else:
            message = (
                f"You can keep at most {limit} uploaded Indices and already have {owned}, "
                f"so there is room for {limit - owned} more, not {new}."
            )
        super().__init__(message)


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
        # Only Owners with uploads, the least recently active first.
        self._by_owner: OrderedDict[str, dict[str, Upload]] = OrderedDict()
        # Endpoints run on a pool of threads.
        self._lock = Lock()

    def get(self, owner: str) -> dict[str, Upload]:
        """The Owner's Indices by name, in the order uploaded."""
        with self._lock:
            return dict(self._touch(owner))

    def add(
        self, owner: str, new: dict[str, pd.Series], reserved: Iterable[str]
    ) -> dict[str, Upload]:
        """Stores all of `new`, each one's Levels in date order, or none when a name is `reserved`
        or already the Owner's, or when they would take the Owner over the limit. One Owner too many
        drops the uploads of the least recently active. Gives what was stored."""
        with self._lock:
            owned = self._touch(owner)
            taken = {name_key(n) for n in [*reserved, *owned]}
            clashes = [n for n in new if name_key(n) in taken]
            if clashes:
                raise NameTaken(clashes)
            if len(owned) + len(new) > MAX_UPLOADS_PER_OWNER:
                raise TooManyUploads(len(owned), len(new))
            added = {n: Upload(levels, secrets.token_urlsafe(8)) for n, levels in new.items()}
            self._by_owner[owner] = owned | added
            if len(self._by_owner) > MAX_OWNERS:
                self._by_owner.popitem(last=False)
            return added

    def delete(self, owner: str, name: str) -> bool:
        """Removes the Owner's Index of exactly this name; False when they have none."""
        with self._lock:
            owned = self._touch(owner)
            if name not in owned:
                return False
            del owned[name]
            if not owned:
                del self._by_owner[owner]
            return True

    def _touch(self, owner: str) -> dict[str, Upload]:
        """The Owner's Indices, marking an Owner who has some as the most recently active."""
        if owner in self._by_owner:
            self._by_owner.move_to_end(owner)
        return self._by_owner.get(owner, {})


@cache
def get_upload_store() -> UploadStore:
    """FastAPI dependency: the one store of the process."""
    return UploadStore()
