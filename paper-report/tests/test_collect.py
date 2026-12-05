"""ネットワークも Claude も使わないオフラインテスト。

    cd paper-report && python -m unittest discover -s tests
"""

import json
import sys
import tempfile
import types
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import collect as c  # noqa: E402


def paper(i, title, abstract, published="2026-11-20", terms=()):
    return c.Paper(title=title, abstract=abstract, doi=f"10.1/{i}", published=published,
                   sources=["openalex"], terms=list(terms))


class QueryTest(unittest.TestCase):
    def test_and_or_query_strings(self):
        q = c.Query.from_config({"keywords": ["6PPDQ", "tire wear"], "required_keywords": ["mice"]})
        self.assertEqual(q.describe(), "(6PPDQ OR tire wear) AND mice")
        self.assertIn('("6PPDQ"[tiab] OR "tire wear"[tiab]) AND ("mice"[tiab])', c.pubmed_query(q))
        self.assertEqual(c.openalex_search(q), '("6PPDQ" OR "tire wear") AND ("mice")')

    def test_required_only(self):
        q = c.Query.from_config({"keywords": [], "required_keywords": ["lung", "6PPD-quinone"]})
        self.assertEqual(q.describe(), "lung AND 6PPD-quinone")
        self.assertEqual(q.groups(), [["lung"], ["6PPD-quinone"]])

    def test_empty_keywords_rejected(self):
        with self.assertRaises(SystemExit):
            c.Query.from_config({"keywords": [], "required_keywords": []})

    def test_study_clause_only_in_only_mode(self):
        only = c.Query.from_config({"keywords": ["x"], "study_type": {"type": "animal", "mode": "only"}})
        prefer = c.Query.from_config({"keywords": ["x"], "study_type": {"type": "animal", "mode": "prefer"}})
        self.assertIn("animals[mh:noexp]", c.pubmed_query(only))
        self.assertNotIn("animals[mh:noexp]", c.pubmed_query(prefer))

    def test_unknown_study_type_ignored(self):
        q = c.Query.from_config({"keywords": ["x"], "study_type": {"type": "plants", "mode": "only"}})
        self.assertIsNone(q.study_type)

    def test_on_topic(self):
        q = c.Query.from_config({"keywords": ["6PPDQ"], "required_keywords": ["mice"]})
        strong = paper(1, "6PPDQ exposure in mice", "We exposed mice to 6PPDQ.")
        weak = paper(2, "Tire particles", "One sentence mentions 6PPDQ and mice.")
        no_req = paper(3, "6PPDQ in rivers", "6PPDQ was measured.")
        self.assertTrue(q.on_topic(strong))
        self.assertFalse(q.on_topic(weak))
        self.assertFalse(q.on_topic(no_req))


class StudyTypeTest(unittest.TestCase):
    def test_classify(self):
        animal = paper(1, "6PPDQ hepatotoxicity in mice", "C57BL/6 mice were exposed. In vivo results...",
                       terms=["Animals", "Mice"])
        human = paper(2, "6PPDQ in urine: a cross-sectional study", "Participants (n=300) ... cohort ...",
                      terms=["Humans", "Cross-Sectional Studies"])
        self.assertEqual(c.classify_study(animal), ["animal"])
        self.assertIn("human", c.classify_study(human))
        self.assertNotIn("animal", c.classify_study(human))

    def test_modes(self):
        a = paper(1, "x", "")
        a.study_types = ["animal"]
        h = paper(2, "x", "")
        h.study_types = ["human"]
        only = c.Query(["x"], study_type="animal", study_mode="only")
        excl = c.Query(["x"], study_type="animal", study_mode="exclude")
        self.assertEqual([only.study_ok(a), only.study_ok(h)], [True, False])
        self.assertEqual([excl.study_ok(a), excl.study_ok(h)], [False, True])

    def test_prefer_adds_score(self):
        a = paper(1, "6PPDQ", "6PPDQ")
        a.study_types = ["animal"]
        h = paper(2, "6PPDQ", "6PPDQ")
        h.study_types = ["human"]
        q = c.Query(["6PPDQ"], study_type="animal", study_mode="prefer")
        c.score_papers([a, h], q, {}, date(2026, 12, 1), 35)
        self.assertAlmostEqual(a.score - h.score, 0.3, places=6)


class RunTest(unittest.TestCase):
    """取得関数を差し替えて run() を通しで動かします。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "reports").mkdir()
        self.root = root
        self.patches = [
            mock.patch.object(c, "CONFIG_PATH", root / "config.json"),
            mock.patch.object(c, "REPORTS_DIR", root / "reports"),
            mock.patch.object(c, "SEEN_PATH", root / "reports" / "seen.json"),
            mock.patch.object(c, "INDEX_PATH", root / "reports" / "index.json"),
            mock.patch.object(c, "full_counts", lambda q, s, e: {}),
            mock.patch.object(c, "fetch_openalex_citations", lambda dois: {}),
        ]
        for p in self.patches:
            p.start()
        self.calls = []
        good = [paper(i, f"6PPDQ toxicity in mice {i}", "6PPDQ " * 3 + "mice in vivo " * 2 + "x" * 300,
                      f"2026-11-{10 + i:02d}", terms=["Animals"]) for i in range(12)]
        weak = [paper(100, "Urban runoff chemistry", "Among many chemicals, 6PPDQ was detected. " + "y" * 300)]

        def fake_pubmed(q, start, end, limit):
            self.calls.append((start, end))
            return [], 0

        self.fetch = [mock.patch.object(c, "fetch_pubmed", fake_pubmed),
                      mock.patch.object(c, "fetch_openalex", lambda q, s, e, l: (good + weak, 13))]
        for p in self.fetch:
            p.start()

    def tearDown(self):
        for p in self.patches + self.fetch:
            p.stop()
        self.tmp.cleanup()

    def write_config(self, **extra):
        cfg = {"theme": "t", "keywords": ["6PPDQ"], "lookback_days": 35, "top_n": 5}
        cfg.update(extra)
        (self.root / "config.json").write_text(json.dumps(cfg))

    def run_once(self, date_="2026-12-01", env=None):
        with mock.patch.dict("os.environ", env or {}, clear=False):
            c.run(types.SimpleNamespace(no_llm=True, date=date_, report_id=None))
        return json.loads((self.root / "reports" / "index.json").read_text())

    def test_monthly(self):
        self.write_config()
        index = self.run_once()
        self.assertEqual(index["reports"][0]["id"], "2026-12")
        r = json.loads((self.root / "reports" / "2026-12.json").read_text())
        self.assertEqual(len(r["papers"]), 5)
        self.assertEqual(r["period"], {"from": "2026-10-27", "to": "2026-12-01"})
        # 一覧は条件に合う論文が先、弱く一致した論文は理由つきで後ろ
        self.assertEqual(len(r["hits"]), 13)
        self.assertNotIn("excluded", r["hits"][0])
        self.assertEqual(r["hits"][-1]["title"], "Urban runoff chemistry")
        self.assertIn("excluded", r["hits"][-1])
        self.assertEqual(sum(h["summarized"] for h in r["hits"]), 5)

    def test_range_is_separate_and_ignored_by_schedule(self):
        self.write_config(date_from="2026-07-01", date_to="2026-09-30")
        index = self.run_once(env={"GITHUB_EVENT_NAME": "workflow_dispatch"})
        rid = "range_2026-07-01_2026-09-30"
        self.assertEqual(self.calls[-1], (date(2026, 7, 1), date(2026, 9, 30)))
        self.assertTrue((self.root / "reports" / f"{rid}.json").exists())
        self.assertFalse((self.root / "reports" / "seen.json").exists())
        # 毎月の自動実行では日付指定を使わない
        index = self.run_once(env={"GITHUB_EVENT_NAME": "schedule"})
        self.assertEqual(self.calls[-1], (date(2026, 10, 27), date(2026, 12, 1)))
        self.assertEqual([r["id"] for r in index["reports"]], ["2026-12", rid])

    def test_range_end_capped_to_today(self):
        self.write_config(date_from="2026-07-01", date_to="2027-01-31")
        self.run_once(env={"GITHUB_EVENT_NAME": "workflow_dispatch"})
        self.assertEqual(self.calls[-1][1], date(2026, 12, 1))


if __name__ == "__main__":
    unittest.main()
