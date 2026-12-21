from pathlib import Path
import unittest

from app.services.rtf_reader import RtfParseError, parse_rtf
from app.services.resources import get_catalog, load_document, load_original_font

ROOT = Path(__file__).resolve().parents[3]


def plain_text(document):
    return "\n".join("".join(run["text"] for run in paragraph["runs"]) for paragraph in document["paragraphs"])


class RtfReaderTests(unittest.TestCase):
    def test_escaped_braces_backslash_and_cp1252_accents(self):
        parsed = parse_rtf(br"{\rtf1\ansi\ansicpg1252 Espa\'f1ol \{seguro\} \\ fin\par}")
        self.assertEqual(plain_text(parsed), "Español {seguro} \\ fin")

    def test_hidden_destinations_objects_pictures_and_fields_are_inert(self):
        raw = br"{\rtf1\ansi visible{\*\unknown SECRET}{\info PRIVATE}{\pict abc}{\object PAYLOAD}{\field{\*\fldinst HYPERLINK evil}{\fldrslt LINK}}fin}"
        parsed = parse_rtf(raw)
        self.assertEqual(plain_text(parsed), "visiblefin")
        self.assertTrue(parsed["warnings"])

    def test_group_scoped_fonts_preserve_carriers_and_order(self):
        raw = br"{\rtf1\ansi{\fonttbl{\f0 Times New Roman;}{\f36 Web Hebrew AD;}}\f0 A\tab{\f36 \'e5\'ee\'ec} Espa\'f1ol}"
        runs = parse_rtf(raw)["paragraphs"][0]["runs"]
        self.assertEqual([(run["kind"], run["text"]) for run in runs], [("plain", "A\t"), ("legacy-font", "åîì"), ("plain", " Español")])

    def test_unicode_fallback_plain_and_hex_are_skipped_exactly(self):
        self.assertEqual(plain_text(parse_rtf(br"{\rtf1\ansi\uc1 ni\u241?o}")), "niño")
        self.assertEqual(plain_text(parse_rtf(br"{\rtf1\ansi\uc2 \u241\'3f?X}")), "ñX")

    def test_paragraphs_tabs_and_line_breaks(self):
        parsed = parse_rtf(br"{\rtf1\ansi uno\tab dos\line tres\par cuatro}")
        self.assertEqual(plain_text(parsed), "uno\tdos\ntres\ncuatro")

    def test_malformed_and_unsupported_inputs_fail_explicitly(self):
        cases = [b"plain", br"{\rtf1\ansi unfinished", br"{\rtf1\ansi x}}", br"{\rtf1\ansi \'zz}", br"{\rtf1\ansi\u241}", br"{\rtf1\ansi\bin3 abc}", br"{\rtf1\ansi\mystery visible}", br"{\rtf1\ansi\f99 text}", b"{\\rtf1\\ansi \x81}"]
        for raw in cases:
            with self.subTest(raw=raw), self.assertRaises(RtfParseError):
                parse_rtf(raw)

    def test_source_depth_and_output_bounds_fail_not_truncate(self):
        for raw in (b"{\\rtf1 " + b"x" * 262144 + b"}", b"{\\rtf1 " + b"{" * 40 + b"}" * 41, b"{\\rtf1 " + b"x" * 131073 + b"}"):
            with self.assertRaises(RtfParseError):
                parse_rtf(raw)

    def test_unknown_custom_glyph_does_not_become_plain_text(self):
        with self.assertRaises(RtfParseError):
            parse_rtf(br"{\rtf1{\fonttbl{\f36 Web Hebrew AD;}}\f36 \'ff}")


class PackagedResourcesTests(unittest.TestCase):
    def test_all_33_allowlisted_sources_load_completely(self):
        catalog = get_catalog()
        self.assertEqual(len(catalog["lexicon"]), 27)
        self.assertEqual(len(catalog["help"]), 6)
        for item in catalog["lexicon"] + catalog["help"]:
            with self.subTest(resource=item["id"]):
                document = load_document(ROOT, item["id"])
                self.assertEqual(document["status"], "complete")
                self.assertTrue(document["paragraphs"])
                self.assertEqual(document["source"]["sha256"], item["sha256"])

    def test_first_lexicon_carriers_are_unchanged_not_hebrew_unicode(self):
        runs = load_document(ROOT, "lexicon-a")["paragraphs"][0]["runs"]
        custom = next(run for run in runs if run["kind"] == "legacy-font")
        self.assertEqual(custom["text"].strip(), "\u00e5\u00ee\u00ec")

    def test_explicit_empty_sections_are_success_not_missing(self):
        for letter, ident in (("K", "k"), ("W", "w"), ("X", "x"), ("Ñ", "enye")):
            document = load_document(ROOT, "lexicon-" + ident)
            self.assertTrue(document["noEntries"])
            self.assertIn("No hay palabras que empiecen por " + letter, plain_text(document))

    def test_arbitrary_paths_and_unknown_ids_are_rejected(self):
        for ident in ("../PENTA.H", "..\\INFO\\LEXICO_A.rtf", "D:\\Codigo_B\\install\\CODIGO_B.EXE", "lexicon-..", "help-99"):
            with self.assertRaises(KeyError):
                load_document(ROOT, ident)

    def test_exact_original_font_hash_and_size(self):
        from hashlib import sha256
        raw = load_original_font(ROOT)
        self.assertEqual(len(raw), 40316)
        self.assertEqual(sha256(raw).hexdigest(), "5a895a752182997e4b400f90769e7c5ee61d9245986855ba98edf8c4fc4689ba")


if __name__ == "__main__":
    unittest.main()
