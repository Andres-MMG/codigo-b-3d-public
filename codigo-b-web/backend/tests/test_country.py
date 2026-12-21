import io
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest import TestCase

from app.country import build_index, country_for


class CountryTests(TestCase):
    def test_offline_boundaries_and_missing_data(self):
        with TemporaryDirectory() as temp:
            path = Path(temp) / "country.bin"
            self.assertEqual(country_for("8.8.8.8", path), "ZZ")
            with path.open("wb") as target:
                build_index(io.StringIO(
                    "8.8.8.0,8.8.8.255,US\n2001:4860::,2001:4860::ff,CL\n"), target)
            for ip, expected in (("8.8.8.0","US"),("8.8.8.255","US"),("8.8.9.0","ZZ"),
                                 ("::ffff:8.8.8.1","US"),("2001:4860::c","CL"),("invalid","ZZ"),
                                 ("127.0.0.1","ZZ"),("2001:4860::100","ZZ")):
                self.assertEqual(country_for(ip, path), expected)
