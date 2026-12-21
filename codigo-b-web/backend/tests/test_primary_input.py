import unittest

from app.services import transliteration as transcription
from app.services.pattern_modes import transform_pattern


class PrimaryInputTests(unittest.TestCase):
    def test_context_and_prepend_order_on_existing_entrypoint(self):
        self.assertEqual(transcription.get_base_patterns("BITCOIN", "latin"), ["ןיוצתיב"])
        self.assertEqual(transcription.get_base_patterns("N A", "latin"), ["א ן"])
        self.assertEqual(transcription.get_base_patterns("123456789", "latin"), ["טחזוהדגבא"])

    def test_23_position_modes_preserve_emitted_finals(self):
        self.assertEqual(transform_pattern("טינן", "atbash"), "ןניי")
        self.assertEqual(transform_pattern("נןת", "next"), "ןןא")
        self.assertEqual(transform_pattern("אט", "previous"), "תח")
        self.assertEqual(transform_pattern(transform_pattern("ט", "atbash"), "atbash"), "י")

    def test_frozen_helper_context_is_not_filtered_before_transcription(self):
        helper = getattr(transcription, "transcribe_latin", None)
        self.assertTrue(callable(helper), "A frozen contextual helper is required")
        self.assertEqual(helper("N0"), "נ")
        self.assertEqual(helper("N?"), "נ")
        self.assertEqual(helper("N A"), "א ן")
        for source, expected in (("SH", "ש"), ("CH", "הצ"), ("Ñ", "ינ"), ("X", "סכ")):
            self.assertEqual(helper(source), expected)
        for source, final, regular in (("C", "ץ", "צ"), ("F", "ף", "פ"), ("P", "ף", "פ"), ("K", "ך", "כ"), ("M", "ם", "מ"), ("N", "ן", "נ")):
            self.assertEqual(helper(source), final)
            self.assertEqual(helper(source + "A"), "א" + regular)

    def test_prepared_values_and_fragment_presentation(self):
        prepare = getattr(transcription, "prepare_primary_input", None)
        self.assertTrue(callable(prepare), "Prepared input values are required")
        value = prepare(" bitcoin ", "latin", "standard")
        self.assertEqual(value.display_pattern, "ןיוצתיב")
        self.assertEqual(value.logical_display, "ביתצוין")
        self.assertEqual(value.search_pattern, "ניוצתיב")
        self.assertEqual(prepare("XÑA", "latin", "standard").logical_display, "סכינא")
        self.assertEqual(prepare(" נןא ", "hebrew", "next").search_pattern, "ןןב")
        self.assertEqual(len(prepare("X" * 12 + "A", "latin", "standard").search_pattern), 25)
        for source in ("AB", "X" * 13):
            with self.assertRaises(ValueError):
                prepare(source, "latin", "standard")

    def test_finite_field_filter_is_separate_and_explicit(self):
        field_filter = getattr(transcription, "filter_latin_field", None)
        self.assertTrue(callable(field_filter), "A finite UI-field filter is required")
        self.assertEqual(field_filter("áâàÄñ 09!?"), "AAAÑ 9")
        prepare = getattr(transcription, "prepare_primary_input", None)
        self.assertTrue(callable(prepare))
        for source in ("A\tBC", "ßAB", "ÄABC"):
            with self.assertRaises(ValueError):
                prepare(source, "latin", "standard")


if __name__ == "__main__":
    unittest.main()
