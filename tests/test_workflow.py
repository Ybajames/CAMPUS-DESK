import json
import tempfile
import unittest
from pathlib import Path
import server

class WorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        server.DATA = Path(cls.tmp.name) / 'tickets.json'

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setUp(self):
        server.save(server.seed())

    def call(self, path, user='coordinator', body=None):
        import io
        handler = server.Handler.__new__(server.Handler)
        handler.path = '/api/' + path
        payload = json.dumps(body).encode() if body is not None else b''
        handler.headers = {'X-Demo-User': user, 'Content-Length': str(len(payload))}
        handler.rfile = io.BytesIO(payload)
        result = []
        handler.reply = lambda code, data: result.extend([code, data])
        if body is None:
            handler.do_GET()
        else:
            handler.do_POST()
        return result

    def test_complete_request_lifecycle_and_persistence(self):
        body = dict(title='Monitor issue', description='No display', building='Hazel Hall', room='201', category='Hardware', urgency='High')
        code, result = self.call('tickets', 'requester-1', body)
        self.assertEqual(code, 200)
        ticket_id = result['ticket']['id']
        endpoint = 'tickets/'+ticket_id
        self.assertEqual(result['ticket']['priority'], 'Normal')
        self.assertEqual(self.call(endpoint, body=dict(action='review', category='Hardware', priority='High', technician=''))[1]['ticket']['status'], 'Reviewed')
        self.assertEqual(self.call(endpoint, body=dict(action='review', category='Hardware', priority='High', technician='tech-1'))[1]['ticket']['status'], 'Assigned')
        for status in ['In Progress', 'Waiting', 'In Progress']:
            code, result = self.call(endpoint, 'tech-1', dict(action='status', status=status))
            self.assertEqual(code, 200)
            self.assertEqual(result['ticket']['status'], status)
        self.assertEqual(self.call(endpoint, 'tech-1', dict(action='status', status='Resolved'))[0], 400)
        self.assertEqual(self.call(endpoint, 'tech-1', dict(action='status', status='Resolved', resolution='Replaced cable and tested.'))[0], 200)
        self.assertEqual(self.call(endpoint, 'requester-1', dict(action='status', status='Closed'))[0], 200)
        self.assertEqual(next(t for t in json.loads(server.DATA.read_text())['tickets'] if t['id']==ticket_id)['status'], 'Closed')
        self.assertEqual(self.call(endpoint, body=dict(action='status', status='In Progress'))[0], 400)

    def test_visibility_and_note_privacy(self):
        self.call('tickets/IT-1001', body=dict(action='note', text='Coordinator confidential'))
        self.call('tickets/IT-1001', 'tech-1', dict(action='note', text='Technician work'))
        requester = self.call('tickets', 'requester-1')[1]['tickets']
        self.assertTrue(all(t['requester']=='requester-1' for t in requester))
        self.assertTrue(all(not t['notes'] for t in requester))
        tech = self.call('tickets', 'tech-1')[1]['tickets']
        self.assertTrue(all(t['technician']=='tech-1' for t in tech))
        self.assertEqual(next(t for t in tech if t['id']=='IT-1001')['notes'][0]['text'], 'Technician work')
        self.assertEqual(len(next(t for t in self.call('tickets')[1]['tickets'] if t['id']=='IT-1001')['notes']), 2)

    def test_reject_unauthorized_and_invalid_actions(self):
        self.assertEqual(self.call('tickets', 'unknown')[0], 403)
        self.assertEqual(self.call('tickets', 'tech-1', {})[0], 403)
        self.assertEqual(self.call('tickets/IT-1001', 'tech-2', dict(action='status', status='Resolved', resolution='x'))[0], 403)
        self.assertEqual(self.call('tickets/IT-1001', 'requester-1', dict(action='review', category='Hardware',priority='High'))[0], 403)
        self.assertEqual(self.call('tickets/IT-1001', 'requester-1', dict(action='note', text='hidden'))[0], 403)
        self.assertEqual(self.call('tickets/IT-1002', body=dict(action='status', status='Closed'))[0], 400)
        self.assertEqual(self.call('tickets', 'requester-1', {})[0], 400)
        self.assertEqual(self.call('tickets/IT-1001', body=dict(action='review', category='Hardware', priority='High', technician=''))[0], 400)
        self.assertEqual(next(t for t in server.load()['tickets'] if t['id']=='IT-1001')['technician'],'tech-1')

    def test_reopen_and_cancel(self):
        self.assertEqual(self.call('tickets/IT-1006', 'requester-2', dict(action='status', status='In Progress'))[1]['ticket']['resolution'], '')
        self.assertEqual(self.call('tickets/IT-1003', 'requester-1', dict(action='status', status='Cancelled'))[0], 200)
        self.assertEqual(self.call('tickets/IT-1003', body=dict(action='status', status='Reviewed'))[0], 400)

    # addition tests: week 13
    def test_missing_title(self):
        body = dict(
            description='No display',
            building='Hazel Hall',
            room='201',
            category='Hardware',
            urgency='High',
        )

        code, result = self.call('tickets', 'requester-1', body)

        self.assertEqual(code, 400)
        self.assertIn('Title is required', result['error'])

    def test_unauthorized_cancel(self):
        ticket_id = 'IT-1001'
        before = next(
            ticket for ticket in server.load()['tickets']
            if ticket['id'] == ticket_id
        )

        code, _ = self.call(
            f'tickets/{ticket_id}',
            'requester-2',
            dict(action='status', status='Cancelled'),
        )

        after = next(
            ticket for ticket in server.load()['tickets']
            if ticket['id'] == ticket_id
        )
        self.assertEqual(code, 403)
        self.assertEqual(after['status'], before['status'])

if __name__ == '__main__':
    unittest.main()
