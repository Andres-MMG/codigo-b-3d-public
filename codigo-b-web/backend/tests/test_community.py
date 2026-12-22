"""Community feed integration tests use disposable data and anonymous clients."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.accounts import account_router
from app.owner import issue_enrollment
from unittest.mock import patch


ORIGIN = "https://app.example.test"
PATH = "/api/v1/account/community"
PASSWORD = "a local test password only"
QUERY = {"pattern": "BERESHIT", "language": "latin", "minSkip": 1, "maxSkip": 10,
         "direction": "both", "patternMode": "standard", "searchIn": "pentateuch", "maxResults": 100}


class CommunityTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        app = FastAPI()
        self.path = Path(folder.name) / "accounts.sqlite3"
        app.include_router(account_router(self.path, ORIGIN))
        self.app = app
        self.anon = self.client()

    def client(self):
        return TestClient(self.app, base_url=ORIGIN, headers={"origin": ORIGIN, "x-codigo-b": "1"})

    def register(self, client, alias):
        response = client.post("/api/v1/account/register", json={"alias": alias, "password": PASSWORD, "termsVersion": "2"})
        self.assertEqual(response.status_code, 201, response.text)
        client.headers["x-codigo-b-account"] = alias

    def post(self, client, **extra):
        return client.post(PATH, json={"query": QUERY, "term": "", "parentId": None, "confirm": True} | extra)

    def test_anonymous_opt_in_has_no_alias_and_can_withdraw(self):
        self.assertEqual(self.anon.get(PATH).json(), {"alias": None, "owner": False, "items": [], "more": False})
        created = self.post(self.anon)
        self.assertEqual(created.status_code, 200, created.text)
        self.assertIn("cb-community-guest", created.headers["set-cookie"])
        item_id = created.json()["id"]
        listing = self.anon.get(PATH).json()
        self.assertEqual(listing["alias"], None)
        self.assertTrue(listing["items"][0]["mine"])
        self.assertEqual(self.anon.post(PATH + "/" + item_id + "/remove", json={}).status_code, 200)
        self.assertEqual(self.anon.get(PATH).json()["items"], [])

    def test_members_only_expose_viewer_alias_and_likes_are_idempotent(self):
        alice, bob = self.client(), self.client()
        self.register(alice, "alicia")
        self.register(bob, "roberto")
        item_id = self.post(alice, term="MARTE").json()["id"]
        listing = bob.get(PATH).json()
        self.assertEqual(listing["alias"], "roberto")
        self.assertNotIn("alicia", str(listing))
        for _ in range(2):
            self.assertEqual(bob.post(PATH + "/" + item_id + "/like", json={"active": True}).status_code, 200)
        self.assertEqual(bob.get(PATH).json()["items"][0]["likes"], 1)
        self.assertEqual(bob.post(PATH + "/" + item_id + "/pin", json={"active": True}).status_code, 403)

    def test_writes_reject_stale_alias_and_unsafe_words(self):
        self.assertEqual(self.post(self.anon, term="https://example.test").status_code, 422)
        self.assertEqual(self.post(self.anon, query={"pattern": "<script>"}).status_code, 422)
        stale = {"x-codigo-b-account": "old-tab"}
        self.assertEqual(self.anon.post(PATH, headers=stale, json={"query": QUERY, "term": "", "parentId": None, "confirm": True}).status_code, 401)

    def test_new_visitor_cannot_own_member_posts_or_moderate(self):
        member = self.client()
        self.register(member, "lector")
        item = self.post(member).json()["id"]
        self.assertFalse(self.anon.get(PATH).json()["items"][0]["mine"])
        for op, body in (("pin", {"active": True}), ("remove", {})):
            self.assertEqual(self.anon.post(f"{PATH}/{item}/{op}", json=body).status_code, 403)
        self.assertEqual(self.anon.get(PATH).json()["items"][0]["id"], item)

    def test_only_the_owner_can_place_a_search_above_more_liked_variants(self):
        owner = self.client()
        self.register(owner, "editor")
        code = issue_enrollment(self.path)
        self.assertEqual(owner.post("/api/v1/account/activate", json={"code": code}).status_code, 200)
        first = self.post(self.anon).json()["id"]
        second = self.post(owner, parentId=first, term="LUNA").json()["id"]
        self.assertEqual(self.anon.post(f"{PATH}/{second}/like", json={"active": True}).status_code, 200)
        self.assertEqual(self.anon.get(PATH).json()["items"][0]["parentId"], first)
        self.assertEqual(owner.post(f"{PATH}/{first}/pin", json={"active": True}).status_code, 200)
        self.assertEqual([r["id"] for r in self.anon.get(PATH).json()["items"]], [first, second])
        self.assertEqual(owner.post(f"{PATH}/{first}/remove", json={}).status_code, 200)
        self.assertIsNone(self.anon.get(PATH).json()["items"][0]["parentId"])

    def test_only_searchable_pairs_and_explicit_consent(self):
        self.assertEqual(self.post(self.anon, confirm=False).status_code, 422)
        self.assertEqual(self.post(self.anon, term="X").status_code, 422)
        self.assertEqual(self.post(self.anon, parentId="").status_code, 404)
        self.assertEqual(self.post(self.anon, query=QUERY | {"pattern": "COVID19"}, term="ESPAÑA").status_code, 200)

    def test_expired_guest_posts_and_votes_disappear_even_before_next_write(self):
        owner = self.client()
        self.register(owner, "editor")
        item = self.post(owner).json()["id"]
        self.post(self.anon)
        self.anon.post(f"{PATH}/{item}/like", json={"active": True})
        with patch("app.community.time", return_value=4000000000):
            listing = self.anon.get(PATH).json()["items"]
        self.assertEqual([(row["id"], row["likes"]) for row in listing], [(item, 0)])

    def test_disabled_community_returns_503(self):
        app = FastAPI()
        app.include_router(account_router(None, ORIGIN))
        client = TestClient(app, base_url=ORIGIN)
        self.assertEqual(client.get(PATH).status_code, 503)
