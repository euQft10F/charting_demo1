"""What can be charted: the Indices there are, and their Levels on their Shared Days."""

import pandas as pd

from app.schemas import IndexInfo


class UnknownIndex(LookupError):
    """Some of the names asked for are not Indices that can be charted."""

    def __init__(self, names: list[str]) -> None:
        super().__init__(f"Unknown Index: {', '.join(names)}")


def entry(name: str, levels: pd.Series, uploaded: bool) -> IndexInfo:
    """`levels` holds the days the Index has a Level, in date order."""
    return IndexInfo(
        name=name,
        start=levels.index[0].date(),
        end=levels.index[-1].date(),
        uploaded=uploaded,
    )


class Catalogue:
    def __init__(self, built_in: pd.DataFrame, uploads: dict[str, pd.Series]) -> None:
        """`built_in` holds one column of Levels per Index, NaN on the days it has none; `uploads`
        are one Owner's Indices, each one's Levels in date order, named after it."""
        built_in_levels = {str(name): levels.dropna() for name, levels in built_in.items()}
        # No upload can take a built-in Index's name, so neither hides the other.
        self._levels = built_in_levels | uploads
        self._uploaded = frozenset(uploads)

    def entries(self) -> list[IndexInfo]:
        """Every Index that can be charted, with its own dates."""
        return [
            entry(name, levels, uploaded=name in self._uploaded)
            for name, levels in self._levels.items()
        ]

    def levels(self, names: list[str]) -> pd.DataFrame:
        """The Levels of the named Indices on their Shared Days, one column each.

        Nothing is filled in. A repeated name gets one column; no Shared Days gives no rows.
        """
        names = list(dict.fromkeys(names))
        unknown = [n for n in names if n not in self._levels]
        if unknown:
            raise UnknownIndex(unknown)
        return pd.concat([self._levels[n] for n in names], axis=1, join="inner")
