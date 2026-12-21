"""Account integration tests use a disposable database and anonymous clients."""
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
import time
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.accounts import account_router


ORIGIN = "https://app.example.test"
BASE = "/api/v1/account"
PASSWORD = "a local test password only"
QUERY = dict(pattern="COVID19", language="latin", minSkip=1, maxSkip=10000,
             direction="both", patternMode="standard", searchIn="pentateuch", maxResults=10000)


class AccountTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "accounts.sqlite3"
        self.app = FastAPI()
        self.app.include_router(account_router(self.path, ORIGIN))
        self.alice = self.client()

    def client(self):
        return TestClient(self.app, base_url=ORIGIN, headers={"origin": ORIGIN, "x-codigo-b": "1"})

    def register(self, client, alias="alicia"):
        res = client.post(BASE + "/register", json=dict(alias=alias, password=PASSWORD, termsVersion="2"))
        self.assertEqual(res.status_code, 201, res.text)
        self.assertEqual(res.json()["alias"], alias)
        client.headers["x-codigo-b-account"] = alias
        cookie = res.headers["set-cookie"]
        for flag in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"):
            self.assertIn(flag, cookie)
        return cookie.split(";")[0]

    def test_credentials_consent_session_and_logout(self):
        a = self.alice
        credentials = dict(alias="alicia", password=PASSWORD)
        for fields in ({}, {"termsVersion": "1"}, {"termsVersion": "2", "password": "weak"}):
            bad = a.post(BASE + "/register", json=credentials | fields)
            self.assertEqual(bad.status_code, 422)
            self.assertNotIn(PASSWORD, bad.text)
        token = self.register(a)
        self.assertEqual(a.post(BASE + "/register", json=credentials | {"termsVersion":"2"}).status_code, 409)
        with closing(sqlite3.connect(self.path)) as db:
            text = "\n".join(db.iterdump())
            self.assertNotIn(PASSWORD, text)
            self.assertNotIn(token.split("=")[1], text)
        self.assertEqual(a.post(BASE + "/logout", json={}).status_code, 200)
        self.assertIsNone(self.client().get(BASE + "/session", headers={"cookie":token}).json()["alias"])
        self.assertEqual(a.post(BASE + "/login", json=credentials | {"password": PASSWORD+"x"}).status_code, 401)
        self.assertEqual(a.post(BASE + "/login", json=credentials).status_code, 200)
        self.assertEqual(a.get(BASE + "/session").json()["alias"], "alicia")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE sessions SET expires=?", (int(time.time()) - 1,))
        self.assertEqual(a.get(BASE + "/searches").status_code, 401)

    def test_private_save_persist_publish_withdraw_and_owner_isolation(self):
        alice, bob, reader = self.alice, self.client(), self.client()
        self.register(alice)
        self.register(bob, "roberto")
        saved = BASE + "/searches"
        item = alice.post(saved, json=QUERY).json()
        self.assertIsNone(item["share"])
        self.assertEqual(item["query"], QUERY)
        self.assertEqual(alice.get(saved).json(), [item])
        self.assertEqual(bob.get(saved).json(), [])
        path = saved + "/" + item["id"]
        self.assertEqual(reader.get(saved).status_code, 401)
        self.assertEqual(reader.get("/api/v1/shared/" + item["id"]).status_code, 404)
        for action in ("publish", "withdraw", "delete"):
            self.assertEqual(bob.post(path + "/" + action, json={"confirm": True}).status_code, 404)
        self.assertEqual(alice.post(path + "/publish", json={}).status_code, 422)
        public = alice.post(path + "/publish", json={"confirm":True}).json()["share"]
        url = "/api/v1/shared/" + public
        response = reader.get(url)
        self.assertEqual(response.json(), {"query": QUERY})
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(alice.post(path + "/withdraw", json={}).status_code, 200)
        self.assertEqual(reader.get(url).status_code, 404)
        again = alice.post(path + "/publish", json={"confirm":True}).json()["share"]
        self.assertNotEqual(public, again)
        self.assertEqual(alice.post(path + "/delete", json={}).status_code, 200)
        self.assertEqual(reader.get("/api/v1/shared/" + again).status_code, 404)
        self.assertEqual(alice.get(saved).json(), [])

    def test_origin_input_and_account_deletion(self):
        a = self.alice
        self.register(a)
        for headers in ({"origin":"https://other.test"}, {"x-codigo-b":""}):
            self.assertEqual(a.post(BASE + "/searches", headers=headers, json=QUERY).status_code, 403)
        for changed in ({"token":"not allowed"}, {"pattern":"<x>"}, {"minSkip":3,"maxSkip":1},
                        {"searchIn":"genesis"}, {"secondaryPattern":"private"}):
            self.assertEqual(a.post(BASE + "/searches", json=QUERY | changed).status_code, 422)
        item = a.post(BASE + "/searches", json=QUERY).json()
        link = a.post(BASE + "/searches/" + item["id"] + "/publish", json={"confirm":True}).json()["share"]
        self.assertEqual(a.post(BASE + "/delete", json={"password":PASSWORD+"x"}).status_code, 401)
        self.assertEqual(a.post(BASE + "/delete", json={"password":PASSWORD}).status_code, 200)
        self.assertEqual(a.get(BASE + "/searches").status_code, 401)
        self.assertEqual(self.client().get("/api/v1/shared/" + link).status_code, 404)

    def test_stale_tab_cannot_save_to_a_different_account(self):
        self.register(self.alice)
        stale = {"x-codigo-b-account": "another"}
        self.assertEqual(self.alice.post(BASE + "/searches", headers=stale, json=QUERY).status_code, 401)
        self.assertEqual(self.alice.get(BASE + "/searches").json(), [])

    def test_quotas_and_deduplication(self):
        self.register(self.alice)
        path = BASE + "/searches"
        for skip in range(1, 51):
            result = self.alice.post(path, json=QUERY | {"minSkip": skip})
            self.assertEqual(result.status_code, 201)
            if skip <= 11:
                publish = path + "/" + result.json()["id"] + "/publish"
                self.assertEqual(self.alice.post(publish, json={"confirm": True}).status_code, 200 if skip <= 10 else 409)
        self.assertEqual(self.alice.post(path, json=QUERY).status_code, 201)
        self.assertEqual(self.alice.post(path, json=QUERY | {"minSkip": 51}).status_code, 409)
        self.assertEqual(len(self.alice.get(path).json()), 50)

    def test_unconfigured_image_does_not_store_accounts(self):
        app = FastAPI()
        app.include_router(account_router(None, ORIGIN))
        client = TestClient(app, base_url=ORIGIN, headers={"origin":ORIGIN, "x-codigo-b":"1"})
        self.assertEqual(client.get(BASE + "/session").json(), {"enabled":False, "alias":None})
        self.assertEqual(client.post(BASE + "/register", json={}).status_code, 503)
