import pytest
from ingest.sources import nara_api


def rec(na_id, *files, title="Project Blue Book photo"):
    return {"naId": na_id, "title": title, "creationDate": "1952-07-19T00:00:00",
            "objects": [{"file": [{"@url": u, "mime": m} for u, m in files]}]}


@pytest.fixture
def api(monkeypatch):
    """Serve one result list per query, in QUERIES order."""
    def go(*per_query):
        lists = iter([*per_query, [], [], []])
        monkeypatch.setattr(nara_api, "_api_ok", lambda: True)
        monkeypatch.setattr(nara_api, "_search", lambda q, limit: iter(next(lists)))
        return nara_api.candidates(set())
    return go


def test_blocked_api_yields_nothing_so_the_snapshot_fallback_runs(monkeypatch):
    monkeypatch.setattr(nara_api, "_api_ok", lambda: False)
    assert nara_api.candidates(set()) == []


def test_image_record_maps_to_a_candidate(api):
    [c] = api([rec(123, ("https://nara.test/a/b.jpg?x=1", "image/jpeg"))])
    assert c.r2_key == "images/nara/123_b.jpg"
    assert c._origin == "https://nara.test/a/b.jpg?x=1"
    assert c._source == "https://catalog.archives.gov/id/123"
    assert (c.kind, c.doc_date, c.archive) == ("image", "1952-07-19", "nara")


def test_images_only_and_untitled_records_skipped(api):
    got = api([rec(1, ("https://n.test/a.pdf", "application/pdf"), ("https://n.test/SCAN.TIF", "")),
               rec(2, ("https://n.test/c.jpg", "image/jpeg"), title=" "),
               {"naId": 3, "title": "no objects"}])
    assert [c.r2_key for c in got] == ["images/nara/1_SCAN.TIF"]


def test_two_images_of_one_record_get_distinct_ids(api):
    got = api([rec(1, ("https://n.test/a.jpg", ""), ("https://n.test/b.jpg", ""))])
    assert len({c.id for c in got}) == 2


@pytest.mark.xfail(strict=True, reason="BUG: `cdn in taken` compares a URL with record ids, so it never matches")
def test_a_photo_matched_by_two_queries_is_listed_once(api):
    hit = rec(1, ("https://n.test/a.jpg", "image/jpeg"))
    assert len(api([hit], [hit])) == 1


@pytest.mark.xfail(strict=True, reason="BUG: the last page shrinks `limit`, which moves the page offset back")
def test_search_pages_do_not_overlap(monkeypatch):
    requests = pytest.importorskip("curl_cffi").requests

    class Res:
        def __init__(self, p):
            start = (p["page"] - 1) * p["limit"]
            self.hits = [{"_source": {"naId": n}} for n in range(start, start + p["limit"])]

        def raise_for_status(self):
            pass

        def json(self):
            return {"body": {"hits": {"hits": self.hits}}}

    monkeypatch.setattr(requests, "get", lambda url, params, **kw: Res(params))
    ids = [r["naId"] for r in nara_api._search({"q": "UFO"}, limit=66)]
    assert ids == list(range(66))
