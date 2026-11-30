import os
import json
import uuid

from datetime import datetime, date, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import (
    FastAPI,
    Form,
    File,
    UploadFile,
    HTTPException,
    Response
)

from fastapi.middleware.cors import CORSMiddleware

import gemini_service as gemini


app = FastAPI(title="VaniSahay")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        os.getenv(
            "FRONTEND_ORIGIN",
            "http://localhost:5173"
        ).rstrip("/")
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
)


# Health check

@app.get("/api/health")
def health():

    return {
        "status": "ok",
        "gemini_configured": bool(
            os.getenv("GEMINI_API_KEY")
        ),
        "calendar_enabled": False,
        "calendar_connected": False,
        "storage": "browser_memory"
    }


# Read current browser session

def read_context(value):

    if len(value) > 250000:
        raise HTTPException(
            413,
            "Session context too large"
        )

    try:

        data = json.loads(value)

        if not isinstance(data, dict):
            raise ValueError()

        for key in ("todos", "reminders", "history"):

            rows = data.get(key, [])

            if (
                not isinstance(rows, list)
                or not all(
                    isinstance(r, dict) for r in rows
                )
            ):
                raise ValueError()

        return data

    except (ValueError, TypeError):

        raise HTTPException(
            400,
            "Invalid session context"
        )


# Process voice or typed commands

@app.post("/api/process")
def process(
    response: Response,
    text: str = Form(""),
    audio: UploadFile | None = File(None),
    browser_timezone: str = Form(""),
    session_context: str = Form("{}")
):

    response.headers["Cache-Control"] = "no-store"

    raw = (
        audio.file.read(10 * 1024 * 1024 + 1)
        if audio else None
    )

    if raw and len(raw) > 10 * 1024 * 1024:
        raise HTTPException(413, "Audio too large")

    if not text.strip() and not raw:
        raise HTTPException(
            400,
            "Speak or type something"
        )

    mime = (
        (audio.content_type or "").split(";")[0]
        if audio else ""
    )

    supported_formats = {
        "audio/webm",
        "audio/wav",
        "audio/mp4",
        "audio/ogg",
        "audio/mpeg"
    }

    if raw and mime not in supported_formats:
        raise HTTPException(
            415,
            "Unsupported audio format"
        )


    # Current time in browser timezone

    try:

        tz = ZoneInfo(
            browser_timezone
            or os.getenv("TZ", "Asia/Kolkata")
        )

    except (ValueError, KeyError):

        tz = ZoneInfo("Asia/Kolkata")

    stamp = datetime.now(tz)


    # Read only current browser's data

    context = read_context(session_context)

    todos = context.get("todos", [])
    reminders = context.get("reminders", [])
    history = context.get("history", [])[:8]


    # Gemini classification

    try:

        result = gemini.classify(
            text,
            raw,
            mime,
            stamp,
            list(reversed(history)),
            reminders,
            todos
        )

    except Exception:

        raise HTTPException(
            502,
            "Gemini could not process input. "
            "Check key, model and quota."
        )

    kind = result.kind
    reply = result.reply

    task = None
    target_id = None

    source = "voice" if raw else "typed"


    # Create to-do or reminder

    if kind in ("todo", "reminder"):

        if not result.text.strip():
            raise HTTPException(
                502,
                "Gemini returned an empty task"
            )

        task = {
            "id": uuid.uuid4().hex,
            "text": result.text.strip(),
            "source": source,
            "createdAt": stamp.isoformat(),
            "completed": False
        }


        # Calculate reminder deadline

        if kind == "reminder":

            try:

                day = date.fromisoformat(
                    result.date or ""
                )

                clock = (
                    time.fromisoformat(result.time)
                    if result.time
                    else time(9)
                )

                if clock.tzinfo is not None:
                    raise ValueError()

                when = datetime.combine(
                    day,
                    clock,
                    tz
                )

                if (
                    not result.time
                    and result.timing == "before"
                ):
                    when -= timedelta(days=1)

                if when <= stamp:
                    raise ValueError()

                task.update(
                    remindAt=when.isoformat(),
                    deadlineDate=day.isoformat(),
                    timing=result.timing,
                    dateOnly=result.time is None
                )

                if (
                    not result.time
                    and result.timing in ("before", "by")
                ):

                    task["text"] += (
                        f" {result.timing} "
                        f"{day.strftime('%d %b')}"
                    )

            except ValueError:

                task = None
                kind = "clarify"
                reply = "What date or time?"

        if task:
            reply = "Okay, added."


    # Delete or complete existing tasks

    elif kind in (
        "delete_todo",
        "delete_reminder",
        "complete_todo",
        "complete_reminder"
    ):

        category = (
            "todo"
            if kind.endswith("todo")
            else "reminder"
        )

        candidates = (
            todos
            if category == "todo"
            else reminders
        )

        target = next(
            (
                r for r in candidates
                if result.target_id
                and r.get("id") == result.target_id
            ),
            None
        )

        if target is None:

            kind = "clarify"

            reply = (
                "Which task?"
                if category == "todo"
                else "Which reminder?"
            )

        else:

            target_id = result.target_id

            reply = (
                "Okay, removed."
                if kind.startswith("delete")
                else "Done."
            )


    # Generate history entry

    entry = {
        "id": uuid.uuid4().hex,
        "text": (
            result.transcript
            or text
            or "Voice message"
        ),
        "source": source,
        "kind": (
            kind
            if kind in ("todo", "reminder")
            else "chat"
        ),
        "createdAt": stamp.isoformat(),
        "reply": reply,
        "action": kind
    }

    if task:

        entry["taskId"] = task["id"]

        if "remindAt" in task:
            entry["remindAt"] = task["remindAt"]

    elif target_id:

        entry["taskId"] = target_id


    # Return result without storing anything on server

    return {
        "kind": kind,
        "reply": reply,
        "task": task,
        "target_id": target_id,
        "history": entry
    }