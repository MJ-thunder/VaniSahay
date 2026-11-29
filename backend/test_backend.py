import os,tempfile,unittest
from unittest.mock import patch
from datetime import datetime
from zoneinfo import ZoneInfo
os.environ['DATA_DIR']=tempfile.mkdtemp()
from fastapi.testclient import TestClient
from main import app
from gemini_service import Intent
class TestPlanner(unittest.TestCase):
    def test_flow(self):
        client=TestClient(app)
        def send(transcript,kind,text,date=None,time=None,timing=None,reply='Okay, added.'):
            with patch('main.gemini.classify',return_value=Intent(transcript=transcript,kind=kind,text=text,date=date,time=time,timing=timing,reply=reply)),patch('main.now',return_value=datetime(2026,11,29,12,tzinfo=ZoneInfo('Asia/Kolkata'))),patch('main.calendar.add',return_value='event123'):
                r=client.post('/api/process',data={'text':transcript}); self.assertEqual(r.status_code,200);return r.json()
        t=send('I have to do laundry','todo','Do laundry');self.assertEqual(t['task']['text'],'Do laundry')
        r=send('Buy flowers before 20 Dec','reminder','Buy flowers','2026-12-20',timing='before');self.assertEqual(r['task']['deadlineDate'],'2026-12-20');self.assertIn('2026-12-19',r['task']['remindAt'])
        c=send('Hello','chat','',reply='Hello!');self.assertIsNone(c['task']);self.assertEqual(len(client.get('/api/chats').json()),3)
        self.assertEqual(len(client.get('/api/todos').json()),1);self.assertEqual(len(client.get('/api/reminders').json()),1)
        self.assertTrue(client.patch('/api/tasks/'+t['task']['id'],json={'completed':True}).json()['completed'])
        self.assertEqual(client.delete('/api/tasks/'+t['task']['id']).status_code,200)
if __name__=='__main__': unittest.main()
