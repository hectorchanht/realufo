import pytest
import ingest.reindex_queue as rq


def test_only_ids_added_in_the_push_run():
    old = "# h\nA-1\n"
    new = "# h\nA-1\nB-2  # why\n\nC-3\nB-2\n"
    assert rq.added(old, new) == ["B-2", "C-3"]


def test_first_version_of_the_file_runs_every_id():
    assert rq.added("", "X-1\n") == ["X-1"]


def test_removing_lines_runs_nothing():
    assert rq.added("A-1\nB-2\n", "A-1\n") == []


def test_unsafe_id_is_refused_not_passed_to_the_shell():
    with pytest.raises(ValueError):
        rq.added("", "A-1; rm -rf /\n")


def test_committed_queue_parses():
    with open(rq.QUEUE) as f:
        assert "AARO-24-F-1426" in rq.parse(f.read())
