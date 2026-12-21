import json
from pathlib import Path
from time import perf_counter
import unittest

from app.services.data_loader import load_canonical_corpus
from app.services.els import search_els
from app.services.transliteration import prepare_primary_input

ROOT = Path(__file__).resolve().parents[3]


class StoredReferenceTests(unittest.TestCase):
    def test_all_ordered_records_and_witnesses_against_stored_static_model(self):
        """Read reference data only; never import or execute the forensic model."""
        directory = ROOT / "analysis/legacy/native/model-06"
        cases = json.loads((directory / "cases.json").read_text(encoding="utf-8"))["cases"]
        references = json.loads((directory / "results.json").read_text(encoding="utf-8"))["cases"]
        by_id = {case["id"]: case for case in references}
        corpus = load_canonical_corpus(ROOT)
        for case in cases:
            with self.subTest(case=case["id"]):
                expected = by_id[case["id"]]
                if not expected["search_executed"]:
                    with self.assertRaises(ValueError):
                        prepare_primary_input(case["source"], "latin", "standard")
                    continue
                prepared = prepare_primary_input(case["source"], "latin" if case["mode"] == "L" else "hebrew", "standard")
                self.assertEqual(list(prepared.search_pattern.encode("cp1255")), expected["prepared"]["pattern_units"])
                started = perf_counter()
                actual = search_els(corpus.text, prepared.search_pattern, 1, case["maximum"], "both")
                self.assertEqual([(hit["start"] + 1, hit["skip"]) for hit in actual.hits],
                                 [(record["position"], record["distance"]) for record in expected["records"]])
                self.assertEqual([(hit["p"], hit["q"], hit["signed_step"]) for hit in actual.hits],
                                 [(record["p"], record["q"], record["signed_step"]) for record in expected["witnesses"]])
                self.assertEqual(actual.orientation_reversed, expected["orientation"]["reversed"])
                self.assertEqual(not actual.partial, expected["full_complete"])
                self.assertEqual(actual.reason, "native_cap" if expected["hit_cap"] else None)
                print(f"REFERENCE {case['id']}: {len(actual.hits)} records, {actual.work_units} pairs, {perf_counter() - started:.3f}s", flush=True)


if __name__ == "__main__":
    unittest.main()
