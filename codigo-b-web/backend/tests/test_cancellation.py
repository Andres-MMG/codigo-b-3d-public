import asyncio
from threading import Event
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app, search_endpoint
from app.schemas import SearchRequest
from app.services.data_loader import CanonicalCorpus
from app.services.els import SearchCancelled, SearchOutcome


class SearchAdmissionTests(unittest.IsolatedAsyncioTestCase):
    async def test_executor_failure_returns_capacity(self):
        class Connected:
            async def is_disconnected(self):
                return False

        from app.main import SEARCH_GATE
        with patch.object(asyncio.get_running_loop(), 'run_in_executor', side_effect=RuntimeError('unavailable')):
            with self.assertRaisesRegex(RuntimeError, 'unavailable'):
                await search_endpoint(SearchRequest(pattern="ברא"), Connected())
        acquired = [SEARCH_GATE.acquire(blocking=False) for _ in range(2)]
        for slot in acquired:
            if slot:
                SEARCH_GATE.release()
        self.assertEqual(acquired, [True, True])

    async def test_disconnect_stops_worker_and_releases_capacity(self):
        stopped = Event()

        class Disconnected:
            async def is_disconnected(self):
                return True

        def compute(*args, **kwargs):
            if kwargs.get('cancelled') is None:
                raise AssertionError('worker needs disconnect callback')
            for _ in range(200):
                if kwargs['cancelled']():
                    stopped.set()
                    raise SearchCancelled
                stopped.wait(.01)
            raise AssertionError('cancellation deadline exceeded')

        with patch('app.main.verified_corpus', return_value=CanonicalCorpus("ברא", "test")), patch('app.main.search_els', compute):
            with self.assertRaises(HTTPException) as error:
                await search_endpoint(SearchRequest(pattern="ברא"), Disconnected())
        self.assertEqual(error.exception.status_code, 499)
        self.assertTrue(stopped.is_set())

    async def test_two_independent_searches_and_rejection_above_capacity(self):
        arrived = [Event(), Event()]
        release = Event()

        def compute(text, pattern, *args, **kwargs):
            arrived[0 if pattern == "ברא" else 1].set()
            release.wait(3)
            return SearchOutcome([])

        def post(term):
            with TestClient(app) as client:
                return client.post('/api/v1/search/els', json={'pattern': term})

        with patch('app.main.verified_corpus', return_value=CanonicalCorpus("ברא", "test")), patch('app.main.search_els', compute):
            jobs = [asyncio.create_task(asyncio.to_thread(post, term)) for term in ("ברא", "משה")]
            try:
                for ready in arrived:
                    self.assertTrue(await asyncio.to_thread(ready.wait, 1.5))
                self.assertEqual((await asyncio.to_thread(post, "אבא")).status_code, 429)
            finally:
                release.set()
                results = await asyncio.gather(*jobs)
            self.assertEqual([r.status_code for r in results], [200, 200])
            self.assertEqual((await asyncio.to_thread(post, "משה")).status_code, 200)
