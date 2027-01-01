"""The one place that turns a request into an Owner."""

import datetime as dt
import secrets

from fastapi import Request, Response

COOKIE = "owner"
COOKIE_LIFETIME = dt.timedelta(days=365)


def get_owner(request: Request, response: Response) -> str:
    """FastAPI dependency: the ID in the request's cookie, or a new one that the response sets.

    This separates people's uploads; it is not authentication.
    """
    if owner := request.cookies.get(COOKIE):
        return owner
    owner = secrets.token_urlsafe(32)
    response.set_cookie(
        COOKIE,
        owner,
        max_age=int(COOKIE_LIFETIME.total_seconds()),
        httponly=True,
        samesite="lax",
    )
    return owner
