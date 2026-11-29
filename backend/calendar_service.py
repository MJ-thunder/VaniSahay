import os, json, secrets, time, httpx
from urllib.parse import urlencode, quote
from datetime import timedelta
from database import DATA
TOKEN = DATA / 'calendar-token.json'
STATES = {}
def config():
    return {'client_id':os.getenv('GOOGLE_CLIENT_ID',''),'client_secret':os.getenv('GOOGLE_CLIENT_SECRET',''),'redirect_uri':os.getenv('GOOGLE_REDIRECT_URI','http://localhost:8000/api/calendar/callback')}
def auth_url():
    c=config()
    if not c['client_id'] or not c['client_secret']: raise RuntimeError('Configure Google OAuth credentials in backend .env')
    state=secrets.token_urlsafe(32); STATES[state]=time.time()
    return 'https://accounts.google.com/o/oauth2/v2/auth?'+urlencode({'client_id':c['client_id'],'redirect_uri':c['redirect_uri'],'scope':'https://www.googleapis.com/auth/calendar.events','response_type':'code','access_type':'offline','prompt':'consent','state':state})
def exchange(code,state):
    if time.time()-STATES.pop(state,0)>600: raise RuntimeError('Invalid or expired OAuth state')
    r=httpx.post('https://oauth2.googleapis.com/token',data={**config(),'code':code,'grant_type':'authorization_code'},timeout=20)
    if not r.is_success: raise RuntimeError('Google authorization failed')
    data=r.json()
    if not data.get('refresh_token'): raise RuntimeError('Google did not return a refresh token; reconnect')
    TOKEN.write_text(json.dumps(data)); TOKEN.chmod(0o600)
def access_token():
    if not TOKEN.exists(): raise RuntimeError('Connect Google Calendar first')
    saved=json.loads(TOKEN.read_text()); c=config(); c.pop('redirect_uri')
    r=httpx.post('https://oauth2.googleapis.com/token',data={**c,'refresh_token':saved['refresh_token'],'grant_type':'refresh_token'},timeout=20)
    if not r.is_success: raise RuntimeError('Calendar authorization expired; reconnect')
    return r.json()['access_token']
def event_request(method, suffix='', body=None):
    r=httpx.request(method,'https://www.googleapis.com/calendar/v3/calendars/primary/events'+suffix,headers={'Authorization':'Bearer '+access_token()},json=body,timeout=20)
    if method=='DELETE' and r.status_code in (404,410): return {}
    if not r.is_success: raise RuntimeError(f'Calendar returned HTTP {r.status_code}')
    return r.json() if r.content else {}
def add(item, when, date_only):
    start={'dateTime':when.isoformat()}; end={'dateTime':(when+timedelta(minutes=15)).isoformat()}
    return event_request('POST',body={'id':item['id'].replace('-',''),'summary':item['text'],'description':'CommuteMind reminder','start':start,'end':end,'reminders':{'useDefault':False,'overrides':[{'method':'popup','minutes':0}]}})['id']
def remove(event_id): event_request('DELETE','/'+quote(event_id,safe=''))
