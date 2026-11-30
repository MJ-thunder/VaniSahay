# VaniSahay

**Speak. Organize. Remember.**

VaniSahay is an AI-powered voice assistant that simplifies everyday task management through natural conversation. Users can create, delete and complete to-do tasks and reminders using voice or text, without navigating complicated menus.

## Live Demo

- [Web application](https://vani-sahay.vercel.app/)
- [Backend health check](https://vanisahay-backend.onrender.com/api/health)
- [GitHub repository](https://github.com/MJ-thunder/VaniSahay)

## Problem Statement

Traditional productivity applications often require multiple manual interactions to record tasks and schedule reminders. VaniSahay provides a conversational alternative that reduces manual effort and supports convenient everyday planning.

## Features

- Voice and text input using natural language.
- AI-powered audio transcription and intent classification using Google Gemini.
- Create, delete and complete to-do tasks and reminders.
- Interpret relative dates and times, such as tomorrow or in ten minutes.
- Context-aware commands and clarification of ambiguous requests.
- Spoken responses and due-reminder alerts using browser speech synthesis.
- Date-wise chat history, including task creation, deletion and completion commands.
- Independent, temporary workspaces for each browser tab or device.
- Fresh workspace on page refresh, with no login or Google Calendar dependency.
- English, Hindi and Hinglish input support through Gemini.

## Architecture

```mermaid
flowchart TD
    A[Voice or typed input] --> B[React frontend]
    B -->|Audio or text, timezone, session context| C[FastAPI backend]
    C --> D[Google Gemini API]
    D -->|Structured intent| C
    C -->|Validated action and reply| B
    B --> E[Browser memory: tasks, reminders, chats]
    B --> F[Web Speech API]
    E --> G[Browser reminder monitor]
    G --> F
```

The frontend records audio and sends it to FastAPI along with the browser's time zone and relevant session context. Gemini interprets the command and returns structured information. The backend validates the action and returns it to the frontend, which updates its own React state. The backend does not use shared SQLite records for the current session-based workflow.

## Technology Stack

| Component | Technology |
| --- | --- |
| Frontend | React, TypeScript, TanStack Start, Vite |
| Styling | Tailwind CSS, Lucide icons |
| Backend | Python, FastAPI, Uvicorn |
| AI | Google Gemini API |
| Audio recording | MediaRecorder API |
| Voice output | Web Speech API |
| Session storage | React state (in-memory) |
| Containerization | Docker, Docker Compose |
| Frontend hosting | Vercel |
| Backend hosting | Render |
| Version control | Git, GitHub |

## Example Commands

| Command | Action |
| --- | --- |
| I have to do laundry. | Create a to-do |
| Delete the laundry task. | Delete a to-do |
| Mark laundry as completed. | Complete a to-do |
| Remind me to check my email in ten minutes. | Schedule a reminder |
| Remind me to call tomorrow at 5 PM. | Schedule a dated reminder |
| Cancel the call reminder. | Delete a reminder |
| Mark the reminder as completed. | Complete a reminder |
| Delete it. | Resolve a contextual reference or ask for clarification |

## Project Structure

```text
VaniSahay/
├── backend/
│   ├── main.py
│   └── gemini_service.py
├── frontend/
│   └── src/
│       ├── components/
│       │   ├── VoiceComposer.tsx
│       │   └── TaskList.tsx
│       ├── lib/
│       │   ├── api.ts
│       │   └── aurelia-store.ts
│       ├── routes/
│       │   └── index.tsx
│       └── test/
│           └── voice-composer.test.tsx
└── docker/
```

This is a simplified overview of the relevant application files.

## Local Development

Prerequisites: Git, Python 3.10 or later, Node.js with npm, and a Google Gemini API key. Docker can be used with the repository's existing container configuration instead of installing runtimes directly.

Clone the repository:

```bash
git clone https://github.com/MJ-thunder/VaniSahay.git
cd VaniSahay
```

### Backend

```bash
cd backend
pip install -r requirements.txt
```

Set the following environment variables in your shell or through your container configuration before starting the backend:

```text
GEMINI_API_KEY=your_api_key
GEMINI_MODEL=your_supported_gemini_model
FRONTEND_ORIGIN=http://localhost:5173
TZ=Asia/Kolkata
```

Start the backend from the backend directory:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

### Frontend

From the repository root:

```bash
cd frontend
npm install
```

Create a frontend `.env` file:

```env
VITE_API_URL=http://localhost:8000
```

Run the frontend:

```bash
npm run dev -- --port 5173
```

Open `http://localhost:5173` and allow microphone access when prompted. Keep API keys on the backend and never commit secrets to GitHub.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Backend configuration and health status |
| POST | `/api/process` | Process audio or text with session context and return a structured action |

## Session Management and Privacy

Tasks, reminders and chat history are kept in the current page's React state. Different browsers, devices and tabs have separate workspaces. Refreshing the page intentionally clears all session data. Relevant conversation context and audio or text are transmitted to the backend and Gemini for processing; in-memory storage does not imply offline processing or guarantee that external providers retain no data.

## Current Limitations

- Refreshing the page clears all tasks, reminders and conversations, including pending reminders.
- Spoken reminders require an active browser session; background tabs may delay alerts.
- Voice availability and pitch depend on the device and browser.
- Internet access and Gemini API availability are required for AI processing.
- Free hosting may introduce cold-start delays.
- This prototype does not implement user authentication, cross-device synchronization or bulk task deletion.

## Future Scope

- Optional persistent personal workspaces and authenticated accounts.
- Reliable background notifications.
- Improved multilingual voice output.
- Optional per-user calendar integration.
- API rate limiting and production security improvements.

## Project Status

Deployed prototype for conversational task and reminder management.

---

**VaniSahay — Your voice, your tasks, your workspace.**
