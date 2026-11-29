
import os
import json
import secrets
import time
import sqlite3
import httpx

from urllib.parse import urlencode, quote
from datetime import timedelta
from database import DATA


# ==================================================
# CONFIGURATION
# ==================================================

TOKEN = DATA / 'calendar-token.json'
STATE_DB = DATA / 'oauth_states.db'

DATA.mkdir(parents=True, exist_ok=True)

STATE_EXPIRY = 600


def config():
    return {
        'client_id': os.getenv('GOOGLE_CLIENT_ID', ''),
        'client_secret': os.getenv('GOOGLE_CLIENT_SECRET', ''),
        'redirect_uri': os.getenv(
            'GOOGLE_REDIRECT_URI',
            'http://localhost:8000/api/calendar/callback'
        )
    }


# ==================================================
# OAUTH STATE STORAGE
# ==================================================

def store_state(state):

    with sqlite3.connect(STATE_DB) as con:

        con.execute("""
            CREATE TABLE IF NOT EXISTS oauth_states (
                state TEXT PRIMARY KEY,
                created_at REAL NOT NULL
            )
        """)

        con.execute(
            "DELETE FROM oauth_states WHERE created_at < ?",
            (time.time() - STATE_EXPIRY,)
        )

        con.execute(
            "INSERT INTO oauth_states VALUES (?, ?)",
            (state, time.time())
        )


def validate_state(state):

    with sqlite3.connect(STATE_DB) as con:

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
            (state, time.time() - STATE_EXPIRY)
        )

        return result.rowcount == 1


# ==================================================
# GOOGLE OAUTH AUTHORIZATION
# ==================================================

def auth_url():

    c = config()

    if not c['client_id'] or not c['client_secret']:
        raise RuntimeError(
            'Google OAuth credentials are not configured'
        )

    state = secrets.token_urlsafe(32)

    store_state(state)

    print('Google OAuth state created', flush=True)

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


# ==================================================
# GOOGLE ERROR HANDLING
# ==================================================

def google_error(response):

    try:
        error = response.json().get('error')

        if isinstance(error, str):
            return error

    except ValueError:
        pass

    return f'HTTP {response.status_code}'


# ==================================================
# TOKEN STORAGE
# ==================================================

def save_token(token):

    TOKEN.parent.mkdir(parents=True, exist_ok=True)

    temporary = TOKEN.with_name(
        f'.calendar-token-{secrets.token_hex(8)}.tmp'
    )

    try:
        fd = os.open(
            temporary,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL,
            0o600
        )

        with os.fdopen(fd, 'w', encoding='utf-8') as file:
            json.dump(token, file)

        os.replace(temporary, TOKEN)

    finally:
        temporary.unlink(missing_ok=True)


# ==================================================
# EXCHANGE AUTHORIZATION CODE
# ==================================================

def exchange(code, state):

    if not validate_state(state):

        print('Google OAuth state validation failed', flush=True)

        raise RuntimeError(
            'Invalid or expired OAuth state. Start a new connection.'
        )

    print('Google OAuth state validated', flush=True)

    c = config()

    try:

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

    except httpx.RequestError:

        raise RuntimeError(
            'Could not reach Google OAuth server'
        )

    if not r.is_success:

        error = google_error(r)

        print(
            f'Google token exchange failed: {error}',
            flush=True
        )

        raise RuntimeError(
            f'Google token exchange failed: {error}'
        )

    token = r.json()

    if not token.get('access_token'):
        raise RuntimeError('Google access token missing')

    if not token.get('refresh_token'):
        raise RuntimeError(
            'Google refresh token missing. Reauthorize Calendar.'
        )

    token['expires_at'] = (
        time.time() + int(token.get('expires_in', 3600))
    )

    try:

        save_token(token)

    except OSError:

        raise RuntimeError(
            'Could not save Google Calendar token'
        )

    print(
        'Google Calendar token saved successfully',
        flush=True
    )


# ==================================================
# GET OR REFRESH ACCESS TOKEN
# ==================================================

def access_token():

    if not TOKEN.exists():
        raise RuntimeError(
            'Connect Google Calendar first'
        )

    try:

        saved = json.loads(
            TOKEN.read_text(encoding='utf-8')
        )

    except (OSError, ValueError):

        raise RuntimeError(
            'Invalid Calendar token. Reconnect Calendar.'
        )

    # Reuse existing valid access token

    if (
        saved.get('access_token')
        and time.time() < saved.get('expires_at', 0) - 60
    ):

        return saved['access_token']

    refresh_token = saved.get('refresh_token')

    if not refresh_token:

        raise RuntimeError(
            'Refresh token missing. Reconnect Calendar.'
        )

    c = config()

    try:

        r = httpx.post(
            'https://oauth2.googleapis.com/token',
            data={
                'client_id': c['client_id'],
                'client_secret': c['client_secret'],
                'refresh_token': refresh_token,
                'grant_type': 'refresh_token'
            },
            timeout=30
        )

    except httpx.RequestError:

        raise RuntimeError(
            'Could not reach Google token server'
        )

    if not r.is_success:

        error = google_error(r)

        raise RuntimeError(
            f'Calendar token refresh failed: {error}'
        )

    updated = r.json()

    if not updated.get('access_token'):

        raise RuntimeError(
            'Google did not return a valid access token'
        )

    saved.update(updated)

    saved['expires_at'] = (
        time.time()
        + int(updated.get('expires_in', 3600))
    )

    save_token(saved)

    print(
        'Google Calendar access token refreshed',
        flush=True
    )

    return saved['access_token']


# ==================================================
# GOOGLE CALENDAR API REQUEST
# ==================================================

def event_request(method, suffix='', body=None):

    url = (
        'https://www.googleapis.com/calendar/v3/'
        'calendars/primary/events'
        + suffix
    )

    token = access_token()

    try:

        r = httpx.request(
            method,
            url,
            headers={
                'Authorization': 'Bearer ' + token
            },
            json=body,
            timeout=30
        )

    except httpx.RequestError:

        raise RuntimeError(
            'Could not reach Google Calendar API'
        )

    # Event is already deleted

    if method == 'DELETE' and r.status_code in (404, 410):

        return {}

    if not r.is_success:

        print(
            f'Calendar API returned HTTP {r.status_code}',
            flush=True
        )

        raise RuntimeError(
            f'Calendar returned HTTP {r.status_code}'
        )

    return r.json() if r.content else {}


# ==================================================
# CREATE GOOGLE CALENDAR EVENT
# ==================================================

def add(item, when, date_only):

    start = {
        'dateTime': when.isoformat()
    }

    end = {
        'dateTime': (
            when + timedelta(minutes=15)
        ).isoformat()
    }

    event = {
        'id': item['id'].replace('-', ''),
        'summary': item['text'],
        'description': 'VaniSahay reminder',
        'start': start,
        'end': end,
        'reminders': {
            'useDefault': False,
            'overrides': [
                {
                    'method': 'popup',
                    'minutes': 0
                }
            ]
        }
    }

    result = event_request(
        'POST',
        body=event
    )

    print(
        'Google Calendar event created',
        flush=True
    )

    return result['id']


# ==================================================
# DELETE GOOGLE CALENDAR EVENT
# ==================================================

def remove(event_id):

    event_request(
        'DELETE',
        '/' + quote(event_id, safe='')
    )

    print(
        'Google Calendar event deleted',
        flush=True
    )
