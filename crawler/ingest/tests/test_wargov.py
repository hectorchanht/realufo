import os
from ingest.sources import wargov

FIX = os.path.join(os.path.dirname(__file__), "fixtures", "wargov_sample.csv")

def test_wargov_candidates_pdf_and_video_skip_aud_and_unresolved():
    cands = wargov.candidates([FIX], {"1010267": "111764159"}, set())
    ids = {c.id: c for c in cands}
    # PDF row -> pdf candidate with R2 pdf url + thumb, origin = war.gov link
    assert "CIA-UAP-017" in ids
    pdf = ids["CIA-UAP-017"]
    assert pdf.kind == "pdf"
    assert pdf.cdn_url == "https://assets.realufo.org/pdfs/wargov/CIA-UAP-017_Foo.pdf"
    assert pdf._origin.startswith("https://www.war.gov/")
    # VID row resolved via dvids map -> video candidate at DOD_<id>.mp4
    vid = ids["FBI-UAP-PR003"]
    assert vid.kind == "video"
    assert vid.cdn_url == "https://assets.realufo.org/videos/wargov/DOD_111764159.mp4"
    # AUD row skipped entirely
    assert all(c.kind != "audio" for c in cands)
    assert len(cands) == 2

def test_title_location_fills_empty_incident_location():
    assert wargov.title_location("DOW-UAP-PR118, Unresolved UAP Report, Gulf of Oman, 2021") == "Gulf of Oman"
    assert wargov.title_location("DOW-UAP-D101, Intelligence Information Report, Unresolved UAP Report, Middle East, 2022") == "Middle East"
    assert wargov.title_location("CIA-UAP-002, Scientific Advisory Panel on Unidentified Flying Objects, Report, 1952-1953") == ""


def test_refresh_csvs_falls_back_per_file(monkeypatch, tmp_path):
    """A blocked war.gov CSV uses the committed copy; the one that downloads stays live."""
    fallback = tmp_path / "repo"
    fallback.mkdir()
    (fallback / "uap-data.csv").write_text("committed")
    work = tmp_path / "work"
    work.mkdir()

    def download(url, dest):
        if url.endswith("uap-data.csv"):
            raise OSError("403")
        with open(dest, "w") as f:
            f.write("live")
    monkeypatch.setattr("ingest.fetch.download", download)
    out = wargov.refresh_csvs(str(work), [str(fallback / "uap-data.csv")])
    assert [open(p).read() for p in out] == ["committed", "live"]


def test_refresh_csvs_skips_a_file_with_no_copy_at_all(monkeypatch, tmp_path):
    def download(url, dest):
        raise OSError("403")
    monkeypatch.setattr("ingest.fetch.download", download)
    assert wargov.refresh_csvs(str(tmp_path), [str(tmp_path / "missing" / "uap-data.csv")]) == []
