"""Synthetic-transcript tests for usage_log.py and usage_report.py. Run: python3 -m unittest discover -s <this dir>"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usage_log
import usage_report


def A(mid, t, out=100, cr=1000, end=0, tools=(), sc=False, model="m1", dup=False):
    d = {"type": "assistant", "uuid": mid + ("x" if dup else ""), "timestamp": t, "isSidechain": sc,
         "message": {"id": mid, "model": model, "stop_reason": "end_turn" if end else "tool_use", "content": list(tools),
                     "usage": {"input_tokens": 1, "cache_read_input_tokens": cr, "output_tokens": out,
                               "cache_creation": {"ephemeral_5m_input_tokens": 0, "ephemeral_1h_input_tokens": 50},
                               "output_tokens_details": {"thinking_tokens": 10}}}}
    return d


def U(uid, t, text):
    return {"type": "user", "uuid": uid, "timestamp": t, "isSidechain": False, "message": {"role": "user", "content": text}}


def TR(uid, t):
    return {"type": "user", "uuid": uid, "timestamp": t, "message": {"content": [{"type": "tool_result", "content": "x"}]}}


PUSH = {"type": "tool_use", "name": "Bash", "input": {"command": "git push -u origin b"}}


def write(path, rows):
    with open(path, "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")


class Usage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.tr = os.path.join(self.tmp, "sess1.jsonl")
        self.out = os.path.join(self.tmp, "docs", "usage")

    def run_all(self, rows):
        write(self.tr, rows)
        usage_log.append(usage_log.collect(self.tr), self.out)
        eps, orphans = usage_report.build_episodes(usage_report.load(self.tmp))
        for e in eps:
            usage_report.summarize(e)
        return eps, orphans

    def test_correction_episode(self):
        rows = [U("u1", "2026-12-01T10:00:00Z", "esegui metodo-30 per favore"),
                A("m1", "2026-12-01T10:00:05Z", out=200), A("m1", "2026-12-01T10:00:05Z", out=200, dup=True),  # duplicate record: counted once
                TR("t1", "2026-12-01T10:00:06Z"),
                A("m2", "2026-12-01T10:00:10Z", end=1),
                U("u2", "2026-12-01T10:05:00Z", "non va, rifai"),
                A("m3", "2026-12-01T10:05:05Z", tools=[PUSH]), A("m4", "2026-12-01T10:05:10Z", end=1),
                U("u3", "2026-12-01T10:30:00Z", "ok, ora metodo-31")]
        eps, _ = self.run_all(rows)
        self.assertEqual(len(eps), 2)  # disjoint task id after the push -> new episode
        e = eps[0]
        self.assertEqual((e["prompts"], e["fixes"], e["push"], e["esito"]), (2, 1, True, "raggiunto"))
        self.assertEqual(e["init"]["out"], 300)  # m1 once (200) + m2 (100)
        self.assertEqual(e["add"]["out"], 200)  # m3 + m4
        self.assertEqual((e["tipo"], e["variante"]), ("libera", "metodo"))
        self.assertGreater(e["share"], 0)

    def test_subagent_and_orphans(self):
        rows = [U("u1", "2026-12-01T10:00:00Z", "/run-task metodo-30"),
                A("s1", "2026-12-01T10:00:03Z", out=500, sc=True), A("m1", "2026-12-01T10:00:09Z", end=1),
                A("s2", "2026-12-01T12:00:00Z", out=7, sc=True)]
        eps, orphans = self.run_all(rows)
        self.assertEqual(eps[0]["tipo"], "run-task")
        self.assertEqual(eps[0]["init"]["out"], 600)
        self.assertEqual(eps[0]["add"]["out"], 0)
        self.assertEqual(len(orphans), 1)

    def test_open_episode_and_idempotent(self):
        rows = [U("u1", "2026-12-01T10:00:00Z", "ciao"), A("m1", "2026-12-01T10:00:02Z")]
        eps, _ = self.run_all(rows)
        self.assertTrue(eps[0]["aperto"])
        self.assertEqual(usage_log.append(usage_log.collect(self.tr), self.out), 0)  # second run adds nothing

    def test_no_text_stored(self):
        self.run_all([U("u1", "2026-12-01T10:00:00Z", "segreto metodo-30"), A("m1", "2026-12-01T10:00:02Z", end=1)])
        raw = open(os.path.join(self.out, "2026-12.jsonl")).read()
        self.assertNotIn("segreto", raw)
        self.assertIn("metodo-30", raw)

    def test_flag_and_outputs(self):
        rows = []
        for n in range(3):
            t = "2026-12-0%dT10:00:" % (n + 1)
            rows += [U("u%d" % n, t + "00Z", "fai metodo-30"), A("a%d" % n, t + "05Z", cr=10, end=1),
                     U("f%d" % n, t + "30Z", "non va"), A("b%d" % n, t + "35Z", out=100000, end=1)]
        eps, orphans = self.run_all(rows)
        groups = usage_report.aggregate(eps)
        self.assertTrue(groups[0]["flag"])
        self.assertIn("EFF proposta", usage_report.eff_lines(groups)[0])
        self.assertIn("<table", usage_report.page(groups, orphans))


if __name__ == "__main__":
    unittest.main()
