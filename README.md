# MiniGPT — Chat • Learn • Create

MiniGPT is a full-stack personal AI chatbot powered by **Google Gemini** (official `google-genai` SDK), **FastAPI**, **SQLite**, and **React + Vite + Tailwind CSS**.

It delivers a ChatGPT-inspired experience with MiniGPT's own branding, real-time Server-Sent Events (SSE) streaming, persistent conversation memory, custom AI assistants, dark & light themes, safe Markdown rendering, and responsive desktop/mobile design.

---

## Features

- **Real Google Gemini AI** — Powered by the official `google-genai` SDK with support for `gemini-3.8-flash` (default), `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, and `gemini-flash-lite-latest`. No hardcoded chatbot answers.
- **Real-Time Streaming (SSE)** — True token-by-token streaming from Gemini over Server-Sent Events with instant **Stop Generating** support.
- **Smart Timeout, Retry & Fallback** — Controlled 18s per-attempt HTTP timeout, cancel-aware exponential backoff for temporary `503`/`429` errors, immediate fail-fast on permanent errors (`401`/`403`/`404`/quota), and one-click **Retry with...** fallback buttons that never silently change your selected model.
- **Persistent Memory (SQLite)** — Automatic saving of conversations, messages, model metadata, like/dislike feedback, custom assistants, and settings across browser refreshes and restarts.
- **5 Built-in Assistants + Custom Assistants** — General, Coding, Study, Creative Writing, and Professional Writing assistants, plus create/edit/delete your own custom system instructions.
- **Full Chat Experience** — Search conversations, date-grouped history, inline rename, delete conversation, clear all history, copy response, copy code blocks, regenerate response, feedback buttons, timestamps, and auto-resizing chat input (`Enter` to send, `Shift + Enter` for a new line).
- **Premium Themes & Branding** — Dark Mode (default `#0B1220` deep navy with `#14B8A6` / `#22D3EE` accents), Light Mode, and System theme switcher, plus MiniGPT's infinity + glowing cube logo, favicon, PWA mobile icons, and branded loading screen.
- **Security First** — API key stays strictly on the backend in `.env` (never exposed to frontend code), Pydantic v2 input validation, safe Markdown rendering (`skipHtml` + URL protocol allowlist), CORS configuration, and duplicate-request protection.

---

## Technologies Used

| Layer | Stack |
|---|---|
| **Frontend** | React 18, Vite, Tailwind CSS, Lucide React, `react-markdown`, `remark-gfm`, `react-syntax-highlighter` |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2, `python-dotenv` |
| **AI SDK** | Google Gemini API via official `google-genai` SDK |
| **Database** | SQLite (WAL mode with foreign keys enabled) |
| **Streaming** | REST API + Server-Sent Events (SSE) |
| **Testing** | Pytest, FastAPI TestClient (`httpx`) |

---

## Project Folder Structure

```text
MiniGPT/
├── backend/
│   ├── __init__.py
│   ├── main.py                 # FastAPI REST + SSE streaming server
│   ├── chatbot.py              # Google GenAI SDK integration, retries & error mapping
│   ├── database.py             # Thread-safe SQLite persistence layer
│   ├── models.py               # Pydantic request/response schemas
│   ├── assistants.py           # 5 built-in AI assistant presets
│   ├── test_backend.py         # Automated pytest backend test suite
│   ├── requirements.txt        # Python dependencies
│   └── .env.example            # Safe environment variable template (placeholders only)
├── frontend/
│   ├── public/
│   │   ├── apple-touch-icon.png
│   │   ├── favicon.ico
│   │   ├── favicon.png
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── manifest.json
│   ├── src/
│   │   ├── assets/
│   │   │   ├── minigpt-reference.jpg
│   │   │   └── minigpt-symbol.png
│   │   ├── components/
│   │   │   ├── assistantIcons.jsx
│   │   │   ├── AssistantsModal.jsx
│   │   │   ├── BrandLogo.jsx
│   │   │   ├── ChatHeader.jsx
│   │   │   ├── ChatInput.jsx
│   │   │   ├── ConfirmModal.jsx
│   │   │   ├── LoadingScreen.jsx
│   │   │   ├── MarkdownRenderer.jsx
│   │   │   ├── MessageBubble.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── Toast.jsx
│   │   │   └── WelcomeScreen.jsx
│   │   ├── hooks/
│   │   │   ├── useChat.js
│   │   │   ├── useSettings.js
│   │   │   └── useTheme.js
│   │   ├── pages/
│   │   │   └── SettingsPage.jsx
│   │   ├── services/
│   │   │   └── api.js          # REST + Fetch SSE streaming client
│   │   ├── styles/
│   │   │   └── index.css       # Tailwind CSS & theme variables
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── start.bat                   # One-click Windows launcher
├── .gitignore                  # Excludes .env, SQLite DBs, node_modules, venv, caches, dist
└── README.md
```

---

## Installation Instructions

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and `npm`
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Clone or Download the Repository
```bash
git clone https://github.com/<your-username>/MiniGPT.git
cd MiniGPT
```

### 2. Install Backend Dependencies
```bash
python -m pip install -r backend/requirements.txt
```
*(Optional: create and activate a virtual environment first with `python -m venv .venv`.)*

### 3. Install Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```
*(On Windows PowerShell, if script execution is restricted, use `npm.cmd install`.)*

---

## How to Configure the Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and create an API key.
2. Copy the template file [backend/.env.example](backend/.env.example) to `backend/.env`.
3. Open `backend/.env` and replace the placeholder value with your real key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000
DATABASE_PATH=minigpt.db
HOST=127.0.0.1
PORT=8000
```

> **Security Note:** Never commit `backend/.env` or share your API key publicly. Both `.env` and local SQLite `*.db` files are already excluded in `.gitignore`.

---

## How to Run the Frontend and Backend

### Option A — One-Click (Windows)
Double-click `start.bat` in the project root to start both servers, then open **http://localhost:5173**.

### Option B — Run Manually in Two Terminals

**Terminal 1 — Backend (FastAPI):**
```bash
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
- Backend API: `http://127.0.0.1:8000`
- Interactive API Docs: `http://127.0.0.1:8000/docs`

**Terminal 2 — Frontend (React + Vite):**
```bash
cd frontend
npm run dev
```
- Web App: `http://localhost:5173`

### Option C — Single-Server Production Build
When `frontend/dist` is built, FastAPI serves both the frontend and backend from a single port:
```bash
cd frontend && npm run build
cd ..
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

---

## Running Tests

```bash
# Backend automated test suite
python -m pytest backend/test_backend.py -v

# Frontend production build check
cd frontend
npm run build
```

---

## Uploading Safely to GitHub

1. Double-check that `.gitignore` is in the repository root.
2. Run:
   ```bash
   git init
   git status
   ```
   Verify that `backend/.env`, `backend/minigpt.db*`, `frontend/node_modules/`, and `frontend/dist/` do **not** appear in `git status`.
3. Commit and push:
   ```bash
   git add .
   git commit -m "Initial commit: MiniGPT AI Chatbot"
   git branch -M main
   git remote add origin https://github.com/<your-username>/MiniGPT.git
   git push -u origin main
   ```

---

## Security Checklist

- [x] `GEMINI_API_KEY` is read strictly on the backend from environment variables
- [x] `backend/.env` and all `.env*` files (except `.env.example`) are ignored by `.gitignore`
- [x] `backend/.env.example` contains placeholder values only
- [x] SQLite databases (`*.db`, `*.db-wal`, `*.db-shm`, `*.db-journal`) are ignored by `.gitignore`
- [x] All user inputs are validated by Pydantic v2
- [x] Safe Markdown rendering (`skipHtml` + URL protocol allowlist)
- [x] Friendly error handling without leaking secrets or stack traces
