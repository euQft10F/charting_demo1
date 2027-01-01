"""Uploading Indices and charting them; each test client is its own Owner."""

import datetime as dt

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from httpx2 import Response

from tests.helpers import ClientFor

WEEK = {"start": "2024-01-01", "end": "2024-01-07"}
DATES = ["2024-01-01", "2024-01-02", "2024-01-03"]
BUILT_IN = ["Index A", "Index B"]


def index(name: str = "Fund", dates: list[str] = DATES, values: list | None = None) -> dict:
    return {"name": name, "dates": dates, "values": [50, 55, 44] if values is None else values}


def upload(client: TestClient, *indices: dict) -> Response:
    return client.post("/api/indices", json={"indices": list(indices)})


def names(client: TestClient) -> list[str]:
    return [i["name"] for i in client.get("/api/indices").json()["indices"]]


def revisions(client: TestClient) -> dict[str, str | None]:
    return {i["name"]: i["revision"] for i in client.get("/api/indices").json()["indices"]}


def test_an_upload_is_stored_and_listed_with_its_own_dates(client: TestClient) -> None:
    res = upload(client, index("  Fund "), index("Other", DATES[1:], [1, 2]))

    assert res.status_code == 201, res.text
    fund, other = (i["revision"] for i in res.json()["indices"])
    uploaded = [
        {
            "name": "Fund",
            "start": "2024-01-01",
            "end": "2024-01-03",
            "uploaded": True,
            "revision": fund,
        },
        {
            "name": "Other",
            "start": "2024-01-02",
            "end": "2024-01-03",
            "uploaded": True,
            "revision": other,
        },
    ]
    assert res.json() == {"indices": uploaded}
    listed = client.get("/api/indices").json()["indices"]
    assert [i["name"] for i in listed] == [*BUILT_IN, "Fund", "Other"]
    assert listed[2:] == uploaded


def test_uploads_can_be_charted_alone_and_with_built_in_indices(client: TestClient) -> None:
    upload(client, index(), index("Other", values=[10, 9, 12]))

    for benchmark, strategy in [("Fund", "Other"), ("Index A", "Fund"), ("Fund", "Index A")]:
        selection = {"benchmark": benchmark, "strategy": strategy, **WEEK}
        levels = client.get("/api/levels", params={"names": [benchmark, strategy]})
        assert levels.json()["dates"] == DATES
        for path in (
            "drawdowns",
            "drawdown-periods",
            "drawdown-performance",
            "performance-buckets",
        ):
            assert client.get(f"/api/{path}", params=selection).status_code == 200
    body = client.get(
        "/api/drawdown-performance",
        params={"benchmark": "Fund", "strategy": "Index A", **WEEK},
    ).json()
    assert body["tooltip_titles"] == ["2024-01-02 – 2024-01-03"]
    assert body["series"][0]["values"] == pytest.approx([-0.2])
    assert body["series"][1]["values"] == pytest.approx([-0.1])


def test_dates_are_sorted_weekends_kept_and_small_levels_left_exact(client: TestClient) -> None:
    # 2024-01-06 and 07 are a weekend.
    res = upload(
        client, index(dates=["2024-01-07", "2024-01-06"], values=[0.000000000123, 100.123456789])
    )

    assert res.status_code == 201, res.text
    assert client.get("/api/levels", params={"names": "Fund"}).json() == {
        "dates": ["2024-01-06", "2024-01-07"],
        "series": [{"name": "Fund", "values": [100.123456789, 0.000000000123]}],
    }


def test_dates_far_from_the_built_in_ones_still_chart(client: TestClient) -> None:
    assert upload(client, index(dates=["1500-01-01", "1500-01-02", "2024-01-03"])).is_success

    res = client.get(
        "/api/drawdowns",
        params={"benchmark": "Fund", "strategy": "Index A", **WEEK},
    )

    assert res.status_code == 200
    assert res.json()["dates"] == ["2024-01-03"]


def test_the_owner_is_kept_in_a_cookie_for_a_year(client: TestClient) -> None:
    cookie = upload(client, index()).headers["set-cookie"].lower()

    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert f"max-age={int(dt.timedelta(days=365).total_seconds())}" in cookie


def test_an_owner_sees_only_their_own_uploads(dataset: pd.DataFrame, client_for: ClientFor) -> None:
    mine, theirs = client_for(dataset), client_for(dataset)
    upload(mine, index("Mine"))

    assert names(theirs) == BUILT_IN
    assert names(mine) == [*BUILT_IN, "Mine"]
    hidden = theirs.get("/api/levels", params={"names": "Mine"})
    missing = theirs.get("/api/levels", params={"names": "Nope"})
    assert hidden.status_code == missing.status_code == 404
    assert hidden.json() == {"detail": "Unknown Index: Mine"}
    assert missing.json() == {"detail": "Unknown Index: Nope"}
    for path in ("drawdowns", "drawdown-periods", "drawdown-performance", "performance-buckets"):
        selection = {"benchmark": "Index A", "strategy": "Mine", **WEEK}
        assert theirs.get(f"/api/{path}", params=selection).status_code == 404


def test_two_owners_can_use_the_same_name(dataset: pd.DataFrame, client_for: ClientFor) -> None:
    mine, theirs = client_for(dataset), client_for(dataset)

    assert upload(mine, index(values=[1, 2, 3])).status_code == 201
    assert upload(theirs, index(values=[4, 5, 6])).status_code == 201

    for client, values in [(mine, [1, 2, 3]), (theirs, [4, 5, 6])]:
        body = client.get("/api/levels", params={"names": "Fund"}).json()
        assert body["series"][0]["values"] == values


@pytest.mark.parametrize("name", ["Index A", " index a ", "FUND", "fund  "])
def test_a_taken_name_is_rejected_and_nothing_is_stored(client: TestClient, name: str) -> None:
    upload(client, index("Fund"))

    res = upload(client, index("New"), index(name))

    assert res.status_code == 409
    assert res.json() == {"detail": f"There is already an Index named “{name.strip()}”."}
    assert names(client) == [*BUILT_IN, "Fund"]


@pytest.mark.parametrize(
    ("bad", "message"),
    [
        (index("  "), "Every Index needs a name."),
        (index("good "), "Names are used more than once: “good”."),
        (index(dates=["2024-01-01", "2024-01-01", "2024-01-02"]), "“Fund” has 2024-01-01 twice."),
        (index(values=[1, 2]), "“Fund” has 3 dates but 2 Levels."),
        (index(values=[1, None, 3]), "“Fund” has no Level on 2024-01-02."),
        (index(values=[1, 0, 3]), "“Fund” has a Level of 0 on 2024-01-02; Levels must be above 0."),
        (
            index(values=[1, 2, -0.5]),
            "“Fund” has a Level of -0.5 on 2024-01-03; Levels must be above 0.",
        ),
        (index(dates=DATES[:1], values=[1]), "“Fund” needs at least 2 Levels."),
    ],
)
def test_invalid_data_is_rejected_and_nothing_is_stored(
    client: TestClient, bad: dict, message: str
) -> None:
    res = upload(client, index("Good"), bad)

    assert res.status_code == 422
    assert res.json() == {"detail": message}
    assert names(client) == BUILT_IN


def test_the_message_names_the_repeated_name(client: TestClient) -> None:
    res = upload(client, index("Other"), index("Fund"), index("Fund"))

    assert res.json() == {"detail": "Names are used more than once: “Fund”."}


def test_an_infinite_level_is_rejected(client: TestClient) -> None:
    # Not valid JSON, but the parser takes it.
    body = '{"indices":[{"name":"Fund","dates":["2024-01-01","2024-01-02"],"values":[1,Infinity]}]}'
    res = client.post("/api/indices", content=body, headers={"content-type": "application/json"})

    assert res.status_code == 422
    assert res.json() == {"detail": "“Fund” has an infinite Level on 2024-01-02."}


def test_an_upload_of_no_indices_is_rejected(client: TestClient) -> None:
    res = upload(client)

    assert res.status_code == 422
    assert res.json() == {"detail": "There are no Indices to upload."}


def test_a_malformed_request_still_gets_a_readable_message(client: TestClient) -> None:
    res = upload(client, {"name": "Fund", "dates": ["soon"]})

    assert res.status_code == 422
    detail = res.json()["detail"]
    assert isinstance(detail, str)
    assert "indices.0.dates.0" in detail
    assert "indices.0.values: Field required" in detail


def test_a_name_that_cannot_be_sent_back_is_rejected_and_not_stored(client: TestClient) -> None:
    # A lone surrogate: valid in a JSON escape, but not encodable as UTF-8.
    body = (
        rb'{"indices": [{"name": "a\ud800", "dates": ["2024-01-01", "2024-01-02"],'
        rb' "values": [1, 2]}]}'
    )

    res = client.post("/api/indices", content=body, headers={"Content-Type": "application/json"})

    assert res.status_code == 422, res.text
    assert res.json() == {"detail": "An Index’s name has characters that can’t be stored."}
    assert names(client) == BUILT_IN


def delete(client: TestClient, name: str) -> Response:
    return client.delete("/api/indices", params={"name": name})


def test_a_deleted_upload_is_gone_and_its_name_is_free(client: TestClient) -> None:
    upload(client, index("Fund"), index("Other"))

    res = delete(client, "Fund")

    assert res.status_code == 204, res.text
    assert names(client) == [*BUILT_IN, "Other"]
    assert client.get("/api/levels", params={"names": "Fund"}).status_code == 404
    assert upload(client, index("Fund", values=[7, 8, 9])).status_code == 201
    body = client.get("/api/levels", params={"names": "Fund"}).json()
    assert body["series"][0]["values"] == [7, 8, 9]


@pytest.mark.parametrize("name", ["S&P 500 / TR", "50% #1?", "a+b=c"])
def test_a_name_with_url_characters_can_be_deleted(client: TestClient, name: str) -> None:
    upload(client, index(name))

    assert delete(client, name).status_code == 204
    assert names(client) == BUILT_IN


def test_only_your_own_uploads_can_be_deleted(dataset: pd.DataFrame, client_for: ClientFor) -> None:
    mine, theirs = client_for(dataset), client_for(dataset)
    upload(mine, index("Mine"))

    for client, name in [(theirs, "Mine"), (mine, "Index A"), (mine, "Nope")]:
        res = delete(client, name)
        assert res.status_code == 404
        assert res.json() == {"detail": f"You have no uploaded Index named “{name}”."}
    assert names(mine) == [*BUILT_IN, "Mine"]


def test_only_uploads_have_a_revision_and_it_stays_while_others_come_and_go(
    client: TestClient,
) -> None:
    upload(client, index("Fund"))
    first = revisions(client)

    upload(client, index("Other"))
    upload(client, index("Fund"))  # rejected, as the name is taken
    delete(client, "Other")

    assert first["Index A"] is None
    assert first["Fund"]
    assert revisions(client) == first


def test_an_upload_under_a_deleted_name_has_a_new_revision(client: TestClient) -> None:
    upload(client, index("Fund"), index("Other"))
    before = revisions(client)

    delete(client, "Fund")
    upload(client, index("Fund"))

    after = revisions(client)
    assert after["Fund"] != before["Fund"]
    assert after["Fund"] != after["Other"]
    assert after["Other"] == before["Other"]


def daily(n: int, name: str = "Fund") -> dict:
    """An Index with `n` Levels, one a day."""
    dates = [str(dt.date(1900, 1, 1) + dt.timedelta(days=i)) for i in range(n)]
    return index(name, dates, [100] * n)


def test_an_index_can_have_20_000_levels_but_no_more(client: TestClient) -> None:
    assert upload(client, daily(20_000)).status_code == 201

    res = upload(client, index("Good"), daily(20_001, "Long"))

    assert res.status_code == 422
    assert res.json() == {"detail": "“Long” has 20,001 Levels; an Index can have at most 20,000."}
    assert names(client) == [*BUILT_IN, "Fund"]


def test_an_upload_can_hold_6_indices_but_no_more(client: TestClient) -> None:
    res = upload(client, *[index(f"Fund {i}") for i in range(7)])

    assert res.status_code == 422
    assert res.json() == {"detail": "An upload can hold at most 6 Indices; this one has 7."}
    assert names(client) == BUILT_IN
    assert upload(client, *[index(f"Fund {i}") for i in range(6)]).status_code == 201


def test_an_owner_can_keep_10_uploads_but_no_more(client: TestClient) -> None:
    assert upload(client, *[index(f"Fund {i}") for i in range(6)]).status_code == 201

    res = upload(client, *[index(f"More {i}") for i in range(5)])

    assert res.status_code == 409
    assert res.json() == {
        "detail": "You can keep at most 10 uploaded Indices and already have 6, "
        "so there is room for 4 more, not 5."
    }
    assert len(names(client)) == len(BUILT_IN) + 6
    assert upload(client, *[index(f"More {i}") for i in range(4)]).status_code == 201

    full = upload(client, index("One too many"))

    assert full.status_code == 409
    assert full.json() == {"detail": "You already have 10 uploaded Indices, the most you can keep."}
    assert len(names(client)) == len(BUILT_IN) + 10


def test_deleting_an_upload_makes_room_for_another(client: TestClient) -> None:
    upload(client, *[index(f"Fund {i}") for i in range(6)])
    upload(client, *[index(f"More {i}") for i in range(4)])

    assert delete(client, "Fund 0").status_code == 204
    assert upload(client, index("New")).status_code == 201
    assert upload(client, index("One too many")).status_code == 409


def owners(n: int, dataset: pd.DataFrame, client_for: ClientFor) -> list[TestClient]:
    """`n` Owners who have each uploaded an Index, the first to upload first."""
    clients = [client_for(dataset) for _ in range(n)]
    for client in clients:
        assert upload(client, index()).status_code == 201
    return clients


def has_uploads(client: TestClient) -> bool:
    return "Fund" in names(client)


def test_the_51st_owner_takes_the_place_of_the_least_recently_active(
    dataset: pd.DataFrame, client_for: ClientFor
) -> None:
    first, second, third, *_ = clients = owners(50, dataset, client_for)
    # Listing and charting both count as activity, so the third is now the least recently active.
    assert has_uploads(first)
    assert second.get("/api/levels", params={"names": "Fund"}).status_code == 200

    (newcomer,) = owners(1, dataset, client_for)

    assert not has_uploads(third)
    assert third.get("/api/levels", params={"names": "Fund"}).status_code == 404
    assert all(has_uploads(c) for c in [*clients[:2], *clients[3:], newcomer])


def test_visitors_who_never_upload_take_no_place(
    dataset: pd.DataFrame, client_for: ClientFor
) -> None:
    clients = owners(49, dataset, client_for)
    for _ in range(3):
        visitor = client_for(dataset)
        assert names(visitor) == BUILT_IN
        assert upload(visitor, index("Index A")).status_code == 409

    clients += owners(1, dataset, client_for)

    assert all(has_uploads(c) for c in clients)


def test_an_owner_who_deletes_every_upload_gives_up_their_place(
    dataset: pd.DataFrame, client_for: ClientFor
) -> None:
    clients = owners(50, dataset, client_for)

    assert delete(clients[-1], "Fund").status_code == 204
    (newcomer,) = owners(1, dataset, client_for)

    assert all(has_uploads(c) for c in [*clients[:-1], newcomer])
