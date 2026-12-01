import pytest
from ingest import cli, d1
from ingest.models import R2_BASE
from ingest.sources import fbi_vault as fv


def test_part_urls_match_the_vault_layout():
    # Parts 01-15 are "UFO Part NN"; the last is "UFO Part 16 (Final)" (checked 2026-10-06)
    assert fv.part_url(1) == "https://vault.fbi.gov/UFO/UFO%20Part%2001/at_download/file"
    assert fv.part_url(15) == "https://vault.fbi.gov/UFO/UFO%20Part%2015/at_download/file"
    assert fv.part_url(16) == "https://vault.fbi.gov/UFO/UFO%20Part%2016%20(Final)/at_download/file"


def test_all_sixteen_parts_become_fbi_pdf_candidates():
    cands = fv.candidates(set(), probe=lambda url: True)
    assert len(cands) == 16
    assert [c.id for c in cands] == [f"FBI-VAULT-UFO-{n:02d}" for n in range(1, 17)]
    assert len({c.cdn_url for c in cands}) == 16
    for n, c in enumerate(cands, 1):
        assert c.archive == "fbi" and c.agency == "FBI" and c.kind == "pdf"
        assert c.cdn_url == f"{R2_BASE}/pdfs/fbi/fbi-vault-ufo-part-{n:02d}.pdf"
        assert c._origin == fv.part_url(n)            # mirrored from the FBI itself
        assert c.title.startswith(c.id + ", FBI Records Vault, UFO Part")


def test_already_ingested_parts_are_not_probed_again():
    probed = []
    taken = {f"FBI-VAULT-UFO-{n:02d}" for n in range(1, 16)}
    cands = fv.candidates(taken, probe=lambda url: probed.append(url) or True)
    assert [c.id for c in cands] == ["FBI-VAULT-UFO-16"]
    assert probed == [fv.part_url(16)]


def test_an_unreachable_part_fails_loudly_not_a_silent_subset():
    with pytest.raises(RuntimeError, match="UFO Part 07"):
        fv.candidates(set(), probe=lambda url: "Part%2007" not in url)


def test_cli_routes_fbi_slug_and_sql_creates_the_archive_row(monkeypatch):
    monkeypatch.setattr(fv, "_probe", lambda url: True)
    monkeypatch.setattr(fv.candidates, "__defaults__", (fv._probe,))
    cands, row = cli._load_source("fbi", set(), "/tmp")
    assert len(cands) == 16 and row["label"] == "FBI Records Vault"
    sql = d1.emit_sql(cands[:1], {"fbi": row})
    assert "INSERT OR IGNORE INTO archives" in sql and "'fbi'" in sql
    assert "'FBI-VAULT-UFO-01','fbi','FBI'" in sql
    assert "https://vault.fbi.gov/UFO/UFO%20Part%2001/at_download/file" in sql   # source_url


def test_fbi_is_in_the_default_cli_sources():
    import inspect
    assert ",fbi" in inspect.getsource(cli.main)
