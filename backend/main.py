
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


# ==================================================
# APPLICATION CONFIGURATION
# ==================================================

app = FastAPI(title="VaniSahay")

ORIGIN = os.getenv(
    "FRONTEND_ORIGIN",
    "http://localhost:5173"
)

CALENDAR_ENABLED = (
    os.getenv("ENABLE_CALENDAR_SYNC", "false")
    .strip()
    .lower() == "true"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[ORIGIN],
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"]
)


# ==================================================
# UTILITY FUNCTIONS
# ==================================================

def uid():
    return uuid.uuid4().hex


def now(browser_timezone=None):

    try:

        timezone = ZoneInfo(
            browser_timezone
            or os.getenv("TZ", "Asia/Kolkata")
        )

    except (ValueError, KeyError):

        timezone = ZoneInfo("Asia/Kolkata")

    return datetime.now(timezone)


# ==================================================
# HEALTH CHECK
# ==================================================

@app.get("/api/health")
def health():

    return {
        "status": "ok",
        "gemini_configured": bool(
            os.getenv("GEMINI_API_KEY")
        ),
        "calendar_enabled": CALENDAR_ENABLED,
        "calendar_connected": (
            CALENDAR_ENABLED and calendar.TOKEN.exists()
        )
    }


# ==================================================
# OPTIONAL GOOGLE CALENDAR
# ==================================================

@app.get("/api/calendar/connect")
def connect():

    if not CALENDAR_ENABLED:
        raise HTTPException(
            403,
            "Google Calendar synchronization is disabled"
        )

    try:

        return RedirectResponse(calendar.auth_url())

    except RuntimeError as e:

        raise HTTPException(400, str(e))


@app.get("/api/calendar/callback")
def callback(code: str, state: str):

    if not CALENDAR_ENABLED:
        raise HTTPException(
            403,
            "Google Calendar synchronization is disabled"
        )

    try:

        calendar.exchange(code, state)

        return RedirectResponse(ORIGIN)

    except RuntimeError as e:

        raise HTTPException(400, str(e))


# ==================================================
# RETRIEVE STORED DATA
# ==================================================

@app.get("/api/todos")
def todos():

    return items("todo")


@app.get("/api/reminders")
def reminders():

    return items("reminder")


@app.get("/api/chats")
def chats():

    return items("history")


# ==================================================
# PROCESS VOICE AND TEXT INPUT
# ==================================================

@app.post("/api/process")
def process(
    text: str = Form(""),
    audio: UploadFile | None = File(None),
    browser_timezone: str = Form("")
):

    raw = (
        audio.file.read(10 * 1024 * 1024 + 1)
        if audio else None
    )

    if raw and len(raw) > 10 * 1024 * 1024:

        raise HTTPException(
            413,
            "Audio too large"
        )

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


    # Current time in the browser's time zone

    stamp = now(browser_timezone)

    source = "voice" if raw else "typed"

    history = list(
        reversed(items("history")[:8])
    )

    active_reminders = [
        r for r in items("reminder")
        if not r.get("completed")
    ]


    # ==================================================
    # GEMINI CLASSIFICATION
    # ==================================================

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
            else "Gemini could not process input"
        )

    kind = result.kind
    reply = result.reply
    task = None
    failed_delete_id = None


    # ==================================================
    # VOICE-BASED REMINDER DELETION
    # ==================================================

    if kind == "delete_reminder":

        target_id = result.target_id

        command = (
            result.transcript or text
        ).strip()

        pattern = (
            r"(?:please\s+)?"
            r"(?:remove|delete|cancel)\s+"
            r"(?:the|that|this|it|my)\s*"
            r"(?:reminder|remainder)?[.!? ]*"
        )

        # Resolve contextual deletion commands

        if re.fullmatch(pattern, command, re.I):

            recent = items("history")

            previous = recent[0] if recent else {}

            if (
                previous.get("kind") == "reminder"
                and any(
                    r["id"] == previous.get("taskId")
                    for r in active_reminders
                )
            ):

                target_id = previous["taskId"]

            elif any(
                r["id"] == previous.get("failedDeleteId")
                for r in active_reminders
            ):

                target_id = previous["failedDeleteId"]

            elif len(active_reminders) == 1:

                target_id = active_reminders[0]["id"]

            else:

                target_id = None


        # Find selected reminder

        target = next(
            (
                r for r in active_reminders
                if r["id"] == target_id
            ),
            None
        )

        if target is None:

            reply = "Which reminder?"

        else:

            try:

                deleted = delete(target["id"])

                if deleted.get("calendarWarning"):

                    reply = "Removed from VaniSahay."

                else:

                    reply = "Okay, removed."

            except HTTPException:

                failed_delete_id = target["id"]

                reply = "Could not remove reminder."

        kind = "chat"


    # ==================================================
    # CREATE TO-DO OR REMINDER
    # ==================================================

    if kind in ("todo", "reminder"):

        if not result.text.strip():

            raise HTTPException(
                502,
                "Gemini returned an empty task"
            )

        task = {
            "id": uid(),
            "text": result.text.strip(),
            "source": source,
            "createdAt": stamp.isoformat(),
            "completed": False
        }


        # ==================================================
        # REMINDER DATE AND TIME
        # ==================================================

        if kind == "reminder":

            try:

                day = date.fromisoformat(
                    result.date or ""
                )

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

                # Date-only "before" reminders

                if (
                    date_only
                    and result.timing == "before"
                ):

                    when -= timedelta(days=1)

                # Reject past reminder times

                if when <= stamp:

                    raise ValueError("Past reminder")

                task.update(
                    remindAt=when.isoformat(),
                    deadlineDate=day.isoformat(),
                    timing=result.timing,
                    dateOnly=date_only
                )

                if (
                    date_only
                    and result.timing in ("before", "by")
                ):

                    task["text"] += (
                        f" {result.timing} "
                        f"{day.strftime('%d %b')}"
                    )

            except ValueError:

                kind = "chat"

                task = None

                reply = "What date or time?"


            # ==================================================
            # OPTIONAL GOOGLE CALENDAR SYNCHRONIZATION
            # ==================================================

            if task:

                task["calendarSynced"] = False

                if (
                    CALENDAR_ENABLED
                    and calendar.TOKEN.exists()
                ):

                    try:

                        task["calendarEventId"] = calendar.add(
                            task,
                            when,
                            date_only
                        )

                        task["calendarSynced"] = True

                    except Exception as e:

                        print(
                            f"Calendar sync failed: "
                            f"{type(e).__name__}",
                            flush=True
                        )

                        task["calendarSynced"] = False

                # IMPORTANT:
                # Do not discard the reminder if
                # Google Calendar is disconnected.


        if task:

            reply = "Okay, added."


    # ==================================================
    # CLARIFICATION
    # ==================================================

    if kind == "clarify":

        kind = "chat"


    # ==================================================
    # SAVE CHAT HISTORY
    # ==================================================

    entry = {
        "id": uid(),
        "text": result.transcript or text,
        "source": source,
        "kind": kind,
        "createdAt": stamp.isoformat(),
        "reply": reply
    }

    if task:

        entry["taskId"] = task["id"]

    if failed_delete_id:

        entry["failedDeleteId"] = failed_delete_id

    if task and "remindAt" in task:

        entry["remindAt"] = task["remindAt"]


    # Save to SQLite

    with db() as con:

        if task:

            save(con, kind, task)

        save(con, "history", entry)


    return {
        "kind": kind,
        "reply": reply,
        "task": task,
        "history": entry
    }


# ==================================================
# TASK COMPLETION
# ==================================================

class Update(BaseModel):

    completed: bool


@app.patch("/api/tasks/{id}")
def update(id: str, body: Update):

    for category in ("todo", "reminder"):

        for item in items(category):

            if item["id"] == id:

                item["completed"] = body.completed

                with db() as con:

                    save(con, category, item)

                return item

    raise HTTPException(
        404,
        "Task not found"
    )


# ==================================================
# DELETE TASK OR REMINDER
# ==================================================

@app.delete("/api/tasks/{id}")
def delete(id: str):

    for category in ("todo", "reminder"):

        for item in items(category):

            if item["id"] == id:

                calendar_warning = None

                # Delete Calendar event if available

                if item.get("calendarEventId"):

                    if (
                        CALENDAR_ENABLED
                        and calendar.TOKEN.exists()
                    ):

                        try:

                            calendar.remove(
                                item["calendarEventId"]
                            )

                        except Exception as e:

                            print(
                                f"Calendar deletion failed: "
                                f"{type(e).__name__}",
                                flush=True
                            )

                            calendar_warning = (
                                "Google Calendar event "
                                "may still exist"
                            )

                    else:

                        calendar_warning = (
                            "Google Calendar event "
                            "may still exist"
                        )


                # Local deletion works independently
                # of Google Calendar.

                with db() as con:

                    con.execute(
                        "DELETE FROM records WHERE id=?",
                        (id,)
                    )

                return {
                    "ok": True,
                    "calendarWarning": calendar_warning
                }

    raise HTTPException(
        404,
        "Task not found"
    )


# ==================================================
# DELETE CHAT HISTORY
# ==================================================

@app.delete("/api/chats/{id}")
def delete_chat(id: str):

    with db() as con:

        con.execute(
            "DELETE FROM records "
            "WHERE id=? AND category=?",
            (id, "history")
        )

    return {"ok": True}
