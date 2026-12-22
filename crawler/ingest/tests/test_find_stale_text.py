"""find_stale_text drives reindex.yml: a wrong answer leaves old text live or rebuilds everything."""
import json

import pytest
from ingest import find_stale_text as fst
from ingest.fulltext import select_pages

GOOD = [f"Page {n} describes an unidentified object observed by the crew. " * 8 for n in (1, 2)]


@pytest.fixture
def run(monkeypatch, capsys):
    def go(r2_text, stored):
        def d1_json(sql):
            if "record_ocr" in sql:
                return [{"id": i} for i in r2_text]
            return [{"id": i, "pages": p} for i, p in stored.items()]
        monkeypatch.setattr(fst.d1, "_d1_json", d1_json)
        monkeypatch.setattr(fst, "fetch_r2", lambda rid: r2_text[rid])
        code = fst.main()
        out = dict(line.split("=", 1) for line in capsys.readouterr().out.splitlines())
        return code, out["STALE_IDS"].strip('"').split(), out["MISSING_IDS"].strip('"').split()
    return go


def r2(pages):
    return [{"text": t} for t in pages]


def row(pages):
    return json.dumps(select_pages(pages)[0])


def test_same_text_is_fresh_and_no_row_is_missing(run):
    assert run({"A-1": r2(GOOD), "B-2": r2(GOOD)}, {"A-1": row(GOOD)}) == (0, [], ["B-2"])


def test_different_extraction_lost_page_and_corrupt_row_are_stale(run):
    texts = {i: r2(GOOD) for i in ("GARBAGE", "LOSTPAGE", "CORRUPT")}
    stored = {"GARBAGE": row(["Completely different words from the old extractor here. " * 8, GOOD[1]]),
              "LOSTPAGE": row(GOOD[:1]), "CORRUPT": "{oops"}
    assert run(texts, stored) == (0, ["GARBAGE", "LOSTPAGE", "CORRUPT"], [])


def test_ids_unsafe_for_the_workflow_eval_are_dropped(run):
    assert run({"$(rm -rf x)": r2(GOOD), "-flag": r2(GOOD), "OK-1": r2(GOOD)}, {}) == (0, [], ["OK-1"])


def test_mass_read_failure_exits_nonzero_but_a_few_are_tolerated(run):
    assert run({f"X-{n}": None for n in range(4)}, {})[0] == 2
    assert run({f"X-{n}": None for n in range(3)}, {})[0] == 0


def test_page_fresh_ignores_layout_but_not_words():
    assert fst.page_fresh(GOOD[0], GOOD[0].upper().replace(" ", "\n"))
    assert not fst.page_fresh(GOOD[0], GOOD[1])
    assert not fst.page_fresh("short", "other")
