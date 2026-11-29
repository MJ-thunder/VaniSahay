import os, json, secrets, time, httpx
from urllib.parse import urlencode, quote
from datetime import timedelta
from database import DATA
import sqlite3
TOKEN = DATA / 'calendar-token.json'
STATES = {}
def config():
    return {'client_id':os.getenv('GOOGLE_CLIENT_ID',''),'client_secret':os.getenv('GOOGLE_CLIENT_SECRET',''),'redirect_uri':os.getenv('GOOGLE_REDIRECT_URI','http://localhost:8000/api/calendar/callback')}
def store_state(state):
    with sqlite3.connect(TOKEN.parent / "oauth_states.db") as con:

        con.execute("""
            CREATE TABLE IF NOT EXISTS oauth_states (
                state TEXT PRIMARY KEY,
                created_at REAL NOT NULL
            )
        """)

        con.execute(
            "DELETE FROM oauth_states WHERE created_at < ?",
            (time.time() - 600,)
        )

        con.execute(
            "INSERT INTO oauth_states VALUES (?, ?)",
            (state, time.time())
        )


def validate_state(state):
    with sqlite3.connect(TOKEN.parent / "oauth_states.db") as con:

        con.execute("""
            CREATE TABLE IF NOT EXISTS oauth_states (
                state TEXT PRIMARY KEY,
                created_at REAL NOT NULL
            )
        """)

        result = con.execute(
            """
            DELETE FROM oauth_states
            WHERE state = ? AND created_at >= ?
            """,
            (state, time.time() - 600)
        )

        return result.rowcount == 1
def auth_url():

    c = config()

    if not c['client_id'] or not c['client_secret']:
        raise RuntimeError(
            'Configure Google OAuth credentials in backend .env'
        )

    state = secrets.token_urlsafe(32)

    store_state(state)

    return (
        'https://accounts.google.com/o/oauth2/v2/auth?'
        + urlencode({
            'client_id': c['client_id'],
            'redirect_uri': c['redirect_uri'],
            'scope': 'https://www.googleapis.com/auth/calendar.events',
            'response_type': 'code',
            'access_type': 'offline',
            'prompt': 'consent',
            'state': state
        })
    )
def exchange(code, state):

    # Validate OAuth state
    if not validate_state(state):
        raise RuntimeError(
            'Invalid or expired OAuth state'
        )

    c = config()

    # Exchange authorization code for access token
    r = httpx.post(
        'https://oauth2.googleapis.com/token',
        data={
            'code': code,
            'client_id': c['client_id'],
            'client_secret': c['client_secret'],
            'redirect_uri': c['redirect_uri'],
            'grant_type': 'authorization_code'
        },
        timeout=30
    )

    if not r.is_success:
        raise RuntimeError(
            f'Google token exchange failed: HTTP {r.status_code}'
        )

    token = r.json()

    if not token.get('access_token'):
        raise RuntimeError('Google access token missing')

    token['expires_at'] = (
        time.time() + token.get('expires_in', 3600)
    )

    # Preserve an existing refresh token if necessary
    if TOKEN.exists() and not token.get('refresh_token'):
        old_token = json.loads(TOKEN.read_text())

        if old_token.get('refresh_token'):
            token['refresh_token'] = old_token['refresh_token']

    # Save authorization token
    TOKEN.parent.mkdir(parents=True, exist_ok=True)

    TOKEN.write_text(json.dumps(token))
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
