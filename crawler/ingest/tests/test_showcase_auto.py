import json, os
from ingest import showcase_auto as sa
from ingest.showcase_auto import unsupported_names, plan, post_text, check, sentences, END_SAY

# DOW-UAP-D172 (Release 08): the report says "the Utah ranch" and never names it.
D172 = {
    "id": "DOW-UAP-D172", "title": "DOW-UAP-D172, BAASS Ten-Month Report", "total_pages": 300,
    "ai_summary": ("This file contains a program report produced by Bigelow Aerospace Advanced Space Studies (BAASS) "
                   "under the AAWSAP contract for the Defense Intelligence Agency in July 2009. It describes cameras "
                   "used at the Utah ranch and a planned underground vault. It lists sightings near Malmstrom and Minot."),
    "ai_sections": [
        {"from": 5, "to": 8, "text": "Contents and the AAWSAP scope of work for the U.S. Defense Intelligence Agency."},
        {"from": 23, "to": 23, "text": "Cameras were installed at the Utah ranch to record activity."},
        {"from": 248, "to": 250, "text": "A database of events at Colares, Brazil, with 94 military-observed events."},
        {"from": 272, "to": 280, "text": "Reports of sightings near Malmstrom, Minot, Wurtsmith and Loring."},
    ],
    "pages": [{"n": 23, "text": "cameras at the Utah ranch"}],
}


def test_guard_fails_on_a_place_the_source_does_not_name():
    # Hector's accuracy guard: the file never says "Skinwalker"; a narration that names it must fail.
    src = sa.source_text(D172)
    assert unsupported_names("Its investigators ran cameras at Skinwalker Ranch.", src) == ["Skinwalker Ranch"]
    assert unsupported_names("The report sends a team to Roswell.", src) == ["Roswell"]
    assert unsupported_names("Its investigators ran cameras at the Utah ranch.", src) == []
    assert unsupported_names("Sightings near Malmstrom and Minot, and at Colares, Brazil.", src) == []


def test_generated_narration_names_only_what_the_record_says():
    beats, text = plan(D172), post_text(D172)
    assert check(D172, beats, text) == []
    said = " ".join(b["say"] for b in beats)
    assert "Skinwalker" not in said and "Malmstrom" in said
    # and the check really runs over what is said: a tampered beat must fail it
    beats[1]["say"] += " It is at Skinwalker Ranch."
    assert check(D172, beats, text) == ["Skinwalker Ranch"]
    assert check(D172, plan(D172), text + " It mentions Roswell.") == ["Roswell"]   # the post text is checked too


def test_plan_shape_hook_pages_and_end_card():
    beats = plan(D172)
    assert beats[0]["page"] == 1 and beats[0]["say"].startswith("This file contains a program report")
    assert [b["page"] for b in beats[1:-1]] == [5, 248, 272]          # first, middle, last section
    assert beats[-1]["say"] == END_SAY and beats[-1]["dim"]
    assert len(beats) <= sa.MAX_BEATS + 1
    assert post_text(D172).startswith("This file contains") and len(post_text(D172)) <= sa.TEXT_MAX


def test_plan_without_sections_spreads_summary_sentences():
    rec = dict(D172, ai_sections=[])
    beats = plan(rec)
    assert [b["say"] for b in beats[1:-1]] == sentences(rec["ai_summary"])[1:]
    assert all(1 <= b["page"] <= 300 for b in beats)


def test_sentences_keep_abbreviations_together():
    assert sentences("The U.S. Navy filed it. Dr. Smith signed. Done.") == ["The U.S. Navy filed it.", "Dr. Smith signed.", "Done."]


def test_hand_made_showcase_wins_and_stop_rules(monkeypatch, capsys):
    assert sa.hand_made("DOW-UAP-D172")                                # showcase/DOW-UAP-D172.py exists in the repo
    monkeypatch.setattr(sa, "load", lambda rid: (_ for _ in ()).throw(AssertionError("must not load a hand-made record")))
    assert sa.main(["--id", "DOW-UAP-D172", "--dry-run"]) == 0
    assert "hand-made" in capsys.readouterr().out
    # no AI summary or no thumb: STOP (hero picks only), never a render
    monkeypatch.setattr(sa, "load", lambda rid: dict(D172, id=rid, status="live", archive="wargov", ai_summary="", thumb="t", pdf="p"))
    monkeypatch.setattr(sa, "render", lambda *a: (_ for _ in ()).throw(AssertionError("no render")))
    assert sa.main(["--id", "XT-1"]) == 0 and "hero picks only" in capsys.readouterr().out
    monkeypatch.setattr(sa, "load", lambda rid: dict(D172, id=rid, status="live", archive="wargov", thumb=None, pdf="p"))
    assert sa.main(["--id", "XT-1"]) == 0 and "hero picks only" in capsys.readouterr().out


def test_guard_failure_uploads_nothing(monkeypatch, capsys):
    bad = dict(D172, id="XT-2", status="live", archive="wargov", thumb="t", pdf="p")
    monkeypatch.setattr(sa, "load", lambda rid: bad)
    monkeypatch.setattr("ingest.fetch.head_ok", lambda url: False)
    monkeypatch.setattr(sa, "post_text", lambda rec: "Footage from Skinwalker Ranch.")
    monkeypatch.setattr(sa, "render", lambda *a: (_ for _ in ()).throw(AssertionError("no render")))
    monkeypatch.setattr(sa.r2, "put", lambda *a: (_ for _ in ()).throw(AssertionError("no upload")))
    assert sa.main(["--id", "XT-2"]) == 1
    assert "Skinwalker Ranch" in capsys.readouterr().err


def test_live_run_uploads_video_then_sidecar_last(monkeypatch, tmp_path):
    rec = dict(D172, id="XT-3", status="live", archive="wargov", thumb="t", pdf="p")
    monkeypatch.setattr(sa, "load", lambda rid: rec)
    monkeypatch.setattr("ingest.fetch.head_ok", lambda url: False)
    monkeypatch.setattr(sa, "render", lambda r, beats, work, out: open(out, "wb").write(b"mp4"))
    puts = []
    monkeypatch.setattr(sa.r2, "put", lambda key, path, ctype: puts.append((key, ctype, open(path, "rb").read())))
    assert sa.main(["--id", "XT-3"]) == 0
    assert [k for k, _, _ in puts] == ["showcase/wargov/XT-3.mp4", "showcase/wargov/XT-3.auto.json"]
    assert json.loads(puts[1][2])["text"] == post_text(rec)
    # already uploaded (by hand or an earlier run): left alone
    puts.clear()
    monkeypatch.setattr("ingest.fetch.head_ok", lambda url: url.endswith(".mp4"))
    assert sa.main(["--id", "XT-3"]) == 0 and puts == []


def test_ingest_workflow_runs_it_behind_the_live_gate():
    wf = open(os.path.join(sa.REPO, ".github", "workflows", "ingest.yml")).read()
    step = wf[wf.index("name: showcase"):]
    step = step[: step.index("\n      - ")]
    assert "python -m ingest.showcase_auto --dry-run" in step and "python -m ingest.showcase_auto |" in step
    assert 'if [ "$LIVE" = "true" ]' in step
