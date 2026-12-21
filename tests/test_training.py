"""Small synthetic plays isolate the target definition without raw downloads."""

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ml"))
from train import completion_rows, features, rows


def action(kind, seconds, index, team=1, pos=1, period=1):
    return {
        "type": {"name": kind},
        "timestamp": f"00:00:{seconds:06.3f}",
        "index": index,
        "period": period,
        "team": {"id": team},
        "possession": pos,
        "duration": 2,
        "location": [65, 34],
        "pass": {"end_location": [81, 40]},
    }


class LabelTests(unittest.TestCase):
    def setUp(self):
        self.p = action("Pass", 10, 1)

    def labels(self, *shots):
        return [label for _, label in rows([self.p, *shots])]

    def test_window_begins_at_arrival(self):
        for time, expected in [(11.999, 0), (12, 1), (22, 1), (22.001, 0)]:
            with self.subTest(time=time):
                self.assertEqual(self.labels(action("Shot", time, 2)), [expected])

    def test_context_must_match(self):
        for different in [{"team": 2}, {"pos": 2}, {"period": 2}]:
            with self.subTest(different=different):
                self.assertEqual(self.labels(action("Shot", 13, 2, **different)), [0])

    def test_only_later_actions_count(self):
        self.assertEqual(self.labels(action("Shot", 15, 0)), [0])

    def test_rebounds_count_once(self):
        self.assertEqual(self.labels(action("Shot", 14, 2), action("Shot", 16, 3)), [1])

    def test_incomplete_pass_is_excluded(self):
        self.p["pass"]["outcome"] = {"name": "Incomplete"}
        self.assertEqual(self.labels(action("Shot", 16, 3)), [])

    def test_provider_assist_flag_is_not_a_feature(self):
        original = list(rows([self.p]))
        self.p["pass"]["shot_assist"] = True
        self.p["pass"]["assisted_shot_id"] = "future"
        self.assertEqual(original, list(rows([self.p])))

    def test_completion_rows_include_failed_passes(self):
        failed = action("Pass", 14, 2)
        failed["pass"]["outcome"] = {"name": "Incomplete"}
        self.assertEqual([label for _, label in completion_rows([self.p, failed])], [1, 0])

    def test_features_are_flank_mirror_invariant(self):
        for coords in [(61, 15, 99, 61), (110, 12, 102, 20), (60, 40, 60, 40)]:
            x, y, u, v = coords
            for a, b in zip(features(x, y, u, v), features(x, 80 - y, u, 80 - v)):
                self.assertAlmostEqual(a, b, places=12)

    def test_model_and_audit_artifacts_are_consistent(self):
        model = json.loads((ROOT / "data/model.json").read_text())
        audit = json.loads((ROOT / "data/audit.json").read_text())
        self.assertIn("contextHgbt", model)
        self.assertIn("contextHgbt", model["completion"])
        self.assertEqual(len(model["ablation"]), len(model["features"]))
        self.assertEqual(audit["rules"]["matches"], 120)
        self.assertEqual(audit["cv"]["frames"], 646)
        self.assertEqual(audit["cv"]["boxes"], 4422)
        self.assertEqual(audit["cv"]["candidates"], 3514)


if __name__ == "__main__":
    unittest.main()
