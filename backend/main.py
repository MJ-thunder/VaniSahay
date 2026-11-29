
import os
import uuid
import re

from datetime import datetime, date, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Form, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from database import db, save, items

import gemini_service as gemini
import calendar_service as calendar


app = FastAPI(title='VaniSahay')

ORIGIN = os.getenv(
    'FRONTEND_ORIGIN',
    'http://localhost:5173'
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[ORIGIN],
    allow_methods=['GET', 'POST', 'PATCH', 'DELETE'],
    allow_headers=['Content-Type']
)


# Utility functions

def uid():
    return uuid.uuid4().hex


def now():
    return datetime.now(
        ZoneInfo(os.getenv('TZ', 'Asia/Kolkata'))
    )


# Health check

@app.get('/api/health')
def health():
    return {
        'status': 'ok',
        'gemini_configured': bool(os.getenv('GEMINI_API_KEY')),
        'calendar_connected': calendar.TOKEN.exists()
    }


# Google Calendar connection

@app.get('/api/calendar/connect')
def connect():
    try:
        return RedirectResponse(calendar.auth_url())
    except RuntimeError as e:
        raise HTTPException(400, str(e))


@app.get('/api/calendar/callback')
def callback(code: str, state: str):
    try:
        calendar.exchange(code, state)
        return RedirectResponse(ORIGIN)
    except RuntimeError as e:
        raise HTTPException(400, str(e))


# Retrieve to-do list

@app.get('/api/todos')
def todos():
    return items('todo')


# Retrieve reminders

@app.get('/api/reminders')
def reminders():
    return items('reminder')


# Retrieve chat history

@app.get('/api/chats')
def chats():
    return items('history')


# Process voice and text input

@app.post('/api/process')
def process(
    text: str = Form(''),
    audio: UploadFile | None = File(None)
):

    raw = (
        audio.file.read(10 * 1024 * 1024 + 1)
        if audio else None
    )

    if raw and len(raw) > 10 * 1024 * 1024:
        raise HTTPException(413, 'Audio too large')

    if not text.strip() and not raw:
        raise HTTPException(400, 'Speak or type something')

    mime = (
        (audio.content_type or '').split(';')[0]
        if audio else ''
    )

    supported_formats = {
        'audio/webm',
        'audio/wav',
        'audio/mp4',
        'audio/ogg',
        'audio/mpeg'
    }

    if raw and mime not in supported_formats:
        raise HTTPException(415, 'Unsupported audio format')

    stamp = now()
    source = 'voice' if raw else 'typed'

    history = list(reversed(items('history')[:8]))

    active_reminders = [
        r for r in items('reminder')
        if not r.get('completed')
    ]

    # Gemini classification

    try:
        result = gemini.classify(
            text,
            raw,
            mime,
            stamp,
            history,
            active_reminders
        )

    except Exception as e:
        raise HTTPException(
            502,
            str(e) if isinstance(e, RuntimeError)
            else 'Gemini could not process input'
        )

    kind = result.kind
    reply = result.reply
    task = None
    failed_delete_id = None

    # Delete reminder using voice or text

    if kind == 'delete_reminder':

        target_id = result.target_id

        command = (result.transcript or text).strip()

        pattern = (
            r'(?:please\s+)?'
            r'(?:remove|delete|cancel)\s+'
            r'(?:the|that|this|it|my)\s*'
            r'(?:reminder|remainder)?[.!? ]*'
        )

        # Resolve contextual commands:
        # Remove the reminder
        # Delete it
        # Cancel that reminder

        if re.fullmatch(pattern, command, re.I):

            recent = items('history')
            previous = recent[0] if recent else {}

            if (
                previous.get('kind') == 'reminder'
                and any(
                    r['id'] == previous.get('taskId')
                    for r in active_reminders
                )
            ):
                target_id = previous['taskId']

            elif any(
                r['id'] == previous.get('failedDeleteId')
                for r in active_reminders
            ):
                target_id = previous['failedDeleteId']

            elif len(active_reminders) == 1:
                target_id = active_reminders[0]['id']

            else:
                target_id = None

        target = next(
            (
                r for r in active_reminders
                if r['id'] == target_id
            ),
            None
        )

        if target is None:

            reply = 'Which reminder?'

        else:

            try:

                delete(target['id'])
                reply = 'Okay, removed.'

            except HTTPException:

                failed_delete_id = target['id']
                reply = 'Could not remove reminder. Reconnect Calendar.'

        kind = 'chat'

    # Create to-do or reminder

    if kind in ('todo', 'reminder'):

        if not result.text.strip():
            raise HTTPException(
                502,
                'Gemini returned an empty task'
            )

        task = {
            'id': uid(),
            'text': result.text.strip(),
            'source': source,
            'createdAt': stamp.isoformat(),
            'completed': False
        }

        # Process reminder date and time

        if kind == 'reminder':

            try:

                day = date.fromisoformat(result.date or '')

                date_only = result.time is None

                clock = (
                    time.fromisoformat(result.time)
                    if result.time else time(9)
                )

                when = datetime.combine(
                    day,
                    clock,
                    stamp.tzinfo
                )

                if date_only and result.timing == 'before':
                    when -= timedelta(days=1)

                if when <= stamp:
                    raise ValueError('Past reminder')

                task.update(
                    remindAt=when.isoformat(),
                    deadlineDate=day.isoformat(),
                    timing=result.timing,
                    dateOnly=date_only
                )

                if (
                    date_only
                    and result.timing in ('before', 'by')
                ):
                    task['text'] += (
                        f' {result.timing} '
                        f'{day.strftime("%d %b")}'
                    )

            except ValueError:

                kind = 'chat'
                task = None
                reply = 'What date or time?'

            # Synchronize with Google Calendar

            if task:

                try:

                    task['calendarEventId'] = calendar.add(
                        task,
                        when,
                        date_only
                    )

                except Exception:

                    task = None
                    kind = 'chat'

                    reply = (
                        'Calendar not synced. '
                        'Reconnect and retry.'
                    )

        if task:
            reply = 'Okay, added.'

    # Store clarification as chat

    if kind == 'clarify':
        kind = 'chat'

    # Save chat history

    entry = {
        'id': uid(),
        'text': result.transcript or text,
        'source': source,
        'kind': kind,
        'createdAt': stamp.isoformat(),
        'reply': reply
    }

    if task:
        entry['taskId'] = task['id']

    if failed_delete_id:
        entry['failedDeleteId'] = failed_delete_id

    if task and 'remindAt' in task:
        entry['remindAt'] = task['remindAt']

    with db() as con:

        if task:
            save(con, kind, task)

        save(con, 'history', entry)

    return {
        'kind': kind,
        'reply': reply,
        'task': task,
        'history': entry
    }


# Task completion model

class Update(BaseModel):
    completed: bool


# Mark task completed

@app.patch('/api/tasks/{id}')
def update(id: str, body: Update):

    for category in ('todo', 'reminder'):

        for item in items(category):

            if item['id'] == id:

                item['completed'] = body.completed

                with db() as con:
                    save(con, category, item)

                return item

    raise HTTPException(404, 'Task not found')


# Delete task and Google Calendar event

@app.delete('/api/tasks/{id}')
def delete(id: str):

    for category in ('todo', 'reminder'):

        for item in items(category):

            if item['id'] == id:

                # Delete associated Google Calendar event

                if item.get('calendarEventId'):

                    try:

                        calendar.remove(
                            item['calendarEventId']
                        )

                    except Exception:

                        raise HTTPException(
                            502,
                            'Calendar deletion failed; reconnect'
                        )

                # Delete from SQLite database

                with db() as con:

                    con.execute(
                        'DELETE FROM records WHERE id=?',
                        (id,)
                    )

                return {'ok': True}

    raise HTTPException(404, 'Task not found')


# Delete chat entry

@app.delete('/api/chats/{id}')
def delete_chat(id: str):

    with db() as con:

        con.execute(
            'DELETE FROM records WHERE id=? AND category=?',
            (id, 'history')
        )

    return {'ok': True}
