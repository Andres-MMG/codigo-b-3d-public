"""Access and minimized-data contract for anonymous traffic reports."""
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.accounts import account_router
from app.owner import issue_enrollment
from app.traffic import TrafficGuard
from app.accounts import configured_accounts

BASE = '/api/v1/account'
ORIGIN = 'https://example.test'
EVENT = {'source': 'youtube', 'consent': '2'}


class StatsAccessTests(unittest.TestCase):
    def test_public_collection_requires_a_contact_and_absolute_private_storage(self):
        config = {'CODIGO_B_ACCOUNT_DIR':str(self.database.parent),'CODIGO_B_ORIGIN':ORIGIN,
                  'CODIGO_B_RESOURCE_MODE':'web','CODIGO_B_OPERATOR':'Test','CODIGO_B_CONTACT':'qa@example.test'}
        for key in ('CODIGO_B_OPERATOR','CODIGO_B_CONTACT','CODIGO_B_ACCOUNT_DIR','CODIGO_B_ORIGIN',None):
            with patch.dict('os.environ', config | ({key:''} if key else {})):
                api = FastAPI()
                api.include_router(configured_accounts())
                client = TestClient(api, base_url=ORIGIN)
                self.assertEqual(client.get('/api/v1/privacy').json()['enabled'], key is None)
                self.assertEqual(client.get(BASE+'/session').json()['enabled'], key is None)

    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / 'accounts.sqlite3'
        self.app = FastAPI()
        self.app.add_middleware(TrafficGuard, trusted_proxy_ips=('10.0.0.2',))
        self.app.include_router(account_router(self.database, ORIGIN))

    def web(self, ip='10.0.0.2'):
        return TestClient(self.app, base_url=ORIGIN, client=(ip, 52212),
                          headers={'origin':ORIGIN, 'x-codigo-b':'1', 'x-forwarded-for':'1.1.1.1'})

    def register(self, alias):
        client = self.web()
        res = client.post(BASE + '/register', json={'alias':alias,'password':'a disposable password','termsVersion':'2'})
        self.assertEqual(res.status_code, 201, res.text)
        client.headers['x-codigo-b-account'] = alias
        return client

    def test_stats_are_not_granted_to_the_first_user_or_by_alias(self):
        other, owner = self.register('admin'), self.register('tester')
        report = BASE + '/statistics'
        self.assertEqual(self.web().get(report).status_code, 401)
        self.assertEqual(other.get(report).status_code, 403)
        self.assertFalse(owner.get(BASE+'/session').json()['owner'])
        code = issue_enrollment(self.database)
        self.assertEqual(other.post(BASE+'/activate', json={'code': 'x'*43}).status_code, 403)
        self.assertEqual(owner.post(BASE+'/activate', json={'code':code}).status_code, 200)
        self.assertEqual(other.post(BASE+'/activate', json={'code':code}).status_code, 403)
        self.assertTrue(owner.get(BASE+'/session').json()['owner'])
        self.assertEqual(other.get(report).status_code, 403)
        response = owner.get(report)
        self.assertEqual(response.status_code, 200)
        self.assertIn('no-store', response.headers['cache-control'])
        self.assertEqual(response.json()['active'], 0)
        with self.assertRaises(ValueError):
            issue_enrollment(self.database)

    def test_expired_grant_and_expired_session_are_denied(self):
        owner = self.register('owner')
        with patch('app.owner.time', return_value=1):
            code = issue_enrollment(self.database)
        self.assertEqual(owner.post(BASE+'/activate', json={'code':code}).status_code, 403)
        code = issue_enrollment(self.database)
        self.assertEqual(owner.post(BASE+'/activate', json={'code':code}).status_code, 200)
        owner.post(BASE+'/logout', json={})
        self.assertEqual(owner.get(BASE+'/statistics').status_code, 401)

    def test_consent_proxy_and_metadata_boundaries(self):
        owner = self.register('owner')
        code = issue_enrollment(self.database)
        self.assertEqual(owner.post(BASE+'/activate', json={'code':code}).status_code, 200)
        guest = self.web()
        path = '/api/v1/visits'
        for data in ({}, {'source':'other'}, EVENT | {'ip':'1.2.3.4'}, EVENT | {'source':'https://x.test/private'}):
            self.assertEqual(guest.post(path, json=data).status_code, 422)
        self.assertEqual(guest.post(path, json=EVENT, headers={'origin':'https://x.test'}).status_code, 403)
        with patch('app.accounts.country_for', return_value='AU') as lookup:
            self.assertEqual(guest.post(path,json=EVENT).status_code, 204)
            lookup.assert_called_with('1.1.1.1')
            self.assertEqual(self.web('8.8.8.8').post(path,json=EVENT).status_code, 204)
            lookup.assert_called_with('8.8.8.8')
        report = owner.get(BASE+'/statistics')
        self.assertEqual(report.json()['today'], 2)
        self.assertNotIn('8.8.8.8', report.text)
        self.assertNotIn('1.1.1.1', report.text)
        self.assertNotIn('owner', report.text)
