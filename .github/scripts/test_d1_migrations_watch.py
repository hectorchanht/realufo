#!/usr/bin/env python3
"""Seam tests for d1_migrations_watch.py: fail if a pending migration is missed,
an unusable D1 answer reads as "all applied", or QUERY stops being a valid read.
Run: python3 -B .github/scripts/test_d1_migrations_watch.py
"""
import os
import sqlite3
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import d1_migrations_watch as w  # noqa: E402


def answer(applied, user_cols):
    """Run the real QUERY on a scratch sqlite, shaped like `wrangler --json`."""
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT)")
    db.executemany("INSERT INTO d1_migrations(name) VALUES (?)", [(n,) for n in applied])
    db.execute(f"CREATE TABLE users ({', '.join(user_cols)})")
    return [{"results": [dict(r) for r in db.execute(w.QUERY)], "success": True}]


class Summarize(unittest.TestCase):
    def test_all_applied(self):
        s = w.summarize(answer(["0055_a.sql", "0056_b.sql"], ["id", "deleted_at"]),
                        ["0055_a.sql", "0056_b.sql", "README.md"])
        self.assertEqual(s, {"applied": 2, "latest_applied": "0056_b.sql", "pending": [],
                             "users_columns": ["id", "deleted_at"]})

    def test_gap_is_pending_even_when_a_later_one_is_applied(self):
        s = w.summarize(answer(["0055_a.sql", "0057_c.sql"], ["id"]),
                        ["0055_a.sql", "0056_b.sql", "0057_c.sql"])
        self.assertEqual(s["pending"], ["0056_b.sql"])

    def test_unusable_answers_raise(self):
        for payload, files in (([{"results": []}], ["0001_a.sql"]),
                               ({"error": {"text": "auth"}}, ["0001_a.sql"]),
                               (answer(["0001_a.sql"], ["id"]), [])):
            with self.assertRaises(Exception):
                w.summarize(payload, files)

    def test_query_only_reads(self):
        self.assertTrue(w.QUERY.startswith("SELECT "))
        self.assertNotIn(";", w.QUERY)


if __name__ == "__main__":
    unittest.main()
