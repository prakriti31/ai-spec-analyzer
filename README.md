# AI Spec Analyzer — Complete Setup & Maintenance Guide

> **Who this guide is for:** Someone setting up this project on a fresh Windows machine with nothing pre-installed. Every step is covered from scratch, including download links, exact commands, and solutions for every error you are likely to encounter.

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Install Git](#2-install-git)
3. [Install Python 3.11](#3-install-python-311)
4. [Install Node.js 20 LTS](#4-install-nodejs-20-lts)
5. [Install Ollama](#5-install-ollama)
6. [Clone the Repository](#6-clone-the-repository)
7. [Set Up the Python Backend](#7-set-up-the-python-backend)
8. [Set Up the React Frontend](#8-set-up-the-react-frontend)
9. [Pull the AI Model](#9-pull-the-ai-model)
10. [Run the Application](#10-run-the-application)
11. [Verify Everything Works](#11-verify-everything-works)
12. [Common Errors and Fixes](#12-common-errors-and-fixes)
13. [Maintenance Manual](#13-maintenance-manual)

---

## 1. System Requirements

Before you begin, confirm your machine meets these minimums:

| Requirement | Minimum | Recommended |
|---|---|---|
| Operating System | Windows 10 64-bit | Windows 11 64-bit |
| RAM | 8 GB | 16 GB or more |
| Disk Space (free) | 10 GB | 20 GB |
| Internet | Required for setup | Required for setup |
| CPU | 4 cores | 8+ cores |
| GPU (optional) | — | NVIDIA with 6+ GB VRAM |

> **Why so much RAM?** The AI model (`llama3.1:8b`) is 4.7 GB in size and needs to be loaded entirely into memory during inference. On an 8 GB machine it runs slowly; on 16 GB it runs comfortably.

---

## 2. Install Git

Git is needed to clone the repository from GitHub.

### Step 1 — Download Git

Go to: **https://git-scm.com/download/win**

The download starts automatically. Save the installer (e.g., `Git-2.47.0-64-bit.exe`).

### Step 2 — Run the installer

1. Double-click the downloaded `.exe` file.
2. Click **Next** on every screen — the defaults are all correct.
3. On the screen "Adjusting your PATH environment", ensure **"Git from the command line and also from 3rd-party software"** is selected (it is by default).
4. Click **Install**, then **Finish**.

### Step 3 — Verify

Open **Command Prompt** (press `Win + R`, type `cmd`, press Enter) and run:

```
git --version
```

Expected output (version number may differ):
```
git version 2.47.0.windows.1
```

If you see this, Git is installed correctly.

---

## 3. Install Python 3.11

The backend requires Python 3.11. Do **not** use Python 3.12+ as some LangChain packages have compatibility issues.

### Step 1 — Download Python 3.11

Go to: **https://www.python.org/downloads/release/python-31110/**

Scroll down to the **Files** section and click:
**"Windows installer (64-bit)"** — filename will be `python-3.11.10-amd64.exe`

### Step 2 — Run the installer

1. Double-click the installer.
2. **IMPORTANT:** Before clicking Install, check the box at the bottom that says **"Add python.exe to PATH"**. This is unchecked by default and must be enabled.
3. Click **"Install Now"**.
4. When the installation finishes, click **"Disable path length limit"** if prompted (recommended).
5. Click **Close**.

### Step 3 — Verify

Open a **new** Command Prompt (the old one will not see the updated PATH) and run:

```
python --version
```

Expected output:
```
Python 3.11.10
```

Also verify pip (the Python package manager):

```
pip --version
```

Expected output:
```
pip 23.x.x from C:\Users\...\Python311\Lib\site-packages\pip (python 3.11)
```

### Troubleshooting

**Problem:** `python` is not recognized as a command.
**Fix:** You forgot to check "Add python.exe to PATH". Run the installer again, choose "Modify", and on the first screen check "Add Python to environment variables".

**Problem:** Running `python` opens the Microsoft Store.
**Fix:** Go to **Settings → Apps → App execution aliases** and disable the Python aliases pointing to the Store.

---

## 4. Install Node.js 20 LTS

Node.js runs the React frontend development server and is used to install JavaScript packages.

### Step 1 — Download Node.js 20 LTS

Go to: **https://nodejs.org/en/download**

Click the **"Windows Installer (.msi) 64-bit"** button for the **LTS** version (currently v20.x).

### Step 2 — Run the installer

1. Double-click the downloaded `.msi` file.
2. Accept the license agreement and click **Next** through all screens.
3. On the "Tools for Native Modules" screen, leave "Automatically install the necessary tools" **unchecked** (this project does not need native modules).
4. Click **Install**, then **Finish**.

### Step 3 — Verify

Open a **new** Command Prompt and run:

```
node --version
npm --version
```

Expected output:
```
v20.18.0
10.8.2
```

(Version numbers may differ slightly — any `v20.x.x` is fine.)

---

## 5. Install Ollama

Ollama is the local AI runtime that runs the `llama3.1:8b` language model entirely on your machine. No data ever leaves your computer.

### Step 1 — Download Ollama

Go to: **https://ollama.com/download**

Click **"Download for Windows"**. Save the installer (`OllamaSetup.exe`).

### Step 2 — Run the installer

1. Double-click `OllamaSetup.exe`.
2. Click **Install** — the installation is automatic.
3. Ollama installs as a background service and places an icon in the system tray (bottom-right corner of the taskbar).

### Step 3 — Verify Ollama is running

Open Command Prompt and run:

```
ollama --version
```

Expected output:
```
ollama version 0.3.x
```

Then check the service is responsive:

```
curl http://localhost:11434
```

Expected output:
```
Ollama is running
```

If `curl` is not available, open your browser and go to `http://localhost:11434`. You should see "Ollama is running".

### Troubleshooting

**Problem:** `ollama` command not recognized after installation.
**Fix:** Restart your computer. Ollama adds itself to PATH but the current terminal session won't see the change.

**Problem:** `curl http://localhost:11434` returns "Connection refused".
**Fix:** Ollama may not have started. Open the Start menu, search for "Ollama", and launch it. Look for the Ollama icon in the system tray.

---

## 6. Clone the Repository

### Step 1 — Open Command Prompt

Press `Win + R`, type `cmd`, press Enter.

### Step 2 — Navigate to where you want the project

For example, to put it in your Downloads folder:

```
cd %USERPROFILE%\Downloads
```

Or to put it on your Desktop:

```
cd %USERPROFILE%\Desktop
```

### Step 3 — Clone the repository

```
git clone https://github.com/prakriti31/ai-spec-analyzer.git
```

This will create a folder called `ai-spec-analyzer` containing all project files.

### Step 4 — Enter the project folder

```
cd ai-spec-analyzer
```

You are now inside the project. All subsequent commands should be run from this folder.

### Verify

```
dir
```

You should see folders: `backend`, `frontend`, and files including `DOCUMENTATION.md`, `SETUP_GUIDE.md`, `.gitignore`.

---

## 7. Set Up the Python Backend

The backend is a FastAPI application. We will create an isolated Python environment (virtual environment) so the project's packages do not conflict with anything else on your machine.

### Step 1 — Create a virtual environment

Make sure you are inside the `ai-spec-analyzer` folder, then run:

```
python -m venv backend\venv
```

This creates a `venv` folder inside `backend` containing an isolated Python installation.

**What this does:** A virtual environment is a self-contained Python installation. Packages installed into it are completely separate from your system Python and from other projects. This prevents version conflicts.

### Step 2 — Activate the virtual environment

```
backend\venv\Scripts\activate
```

Your prompt will change to show `(venv)` at the beginning:
```
(venv) C:\Users\...\ai-spec-analyzer>
```

> **Every time you open a new terminal to work with this project, you must activate the virtual environment first.**

### Step 3 — Upgrade pip

```
python -m pip install --upgrade pip
```

This ensures you have the latest version of the package installer.

### Step 4 — Install all Python dependencies

```
pip install -r backend\requirements.txt
```

This will download and install approximately 20–25 packages. On a typical internet connection, expect this to take 2–5 minutes.

Watch the output for any lines containing `ERROR`. If you see errors, see [Section 12](#12-common-errors-and-fixes).

### Step 5 — Verify key packages are installed

```
python -c "import fastapi; import langchain_ollama; import pdfplumber; print('All OK')"
```

Expected output:
```
All OK
```

If any `ModuleNotFoundError` appears, run `pip install -r backend\requirements.txt` again and check your internet connection.

### Step 6 — Create the uploads folder

The backend saves uploaded files temporarily to a folder called `uploads` inside `backend`. Create it:

```
mkdir backend\uploads
```

(If it already exists, this command is harmless and will say "A subdirectory or file backend\uploads already exists".)

### Deactivate the virtual environment

When you are done working with the project, you can deactivate the virtual environment:

```
deactivate
```

---

## 8. Set Up the React Frontend

The frontend is a React application built with Vite. Node.js's package manager (`npm`) handles all JavaScript dependencies.

### Step 1 — Navigate to the frontend folder

Open a **new** Command Prompt window (keep the backend window open) and navigate to the project:

```
cd %USERPROFILE%\Downloads\ai-spec-analyzer\frontend
```

(Adjust the path if you cloned to a different location.)

### Step 2 — Install JavaScript dependencies

```
npm install
```

This reads `package.json` and installs all listed packages into a `node_modules` folder. Expect this to take 1–3 minutes and download several hundred packages.

When complete, you will see a summary like:
```
added 312 packages, and audited 313 packages in 45s
```

### Step 3 — Verify

```
npm list --depth=0 2>nul | findstr /i "react vite recharts jspdf"
```

You should see these packages listed. If any are missing, re-run `npm install`.

### Troubleshooting

**Problem:** `npm install` hangs for more than 10 minutes.
**Fix:** Press `Ctrl+C` to cancel. Check your internet connection. Then run:
```
npm cache clean --force
npm install
```

**Problem:** `EACCES: permission denied` errors.
**Fix:** Right-click Command Prompt, choose "Run as administrator", navigate to the folder, and re-run `npm install`.

**Problem:** `npm` is not recognized.
**Fix:** Node.js was not added to PATH. Reinstall Node.js from Step 4 and ensure the installer completes without errors.

---

## 9. Pull the AI Model

Ollama needs to download the `llama3.1:8b` model. This is a one-time download of approximately **4.7 GB**.

### Step 1 — Make sure Ollama is running

Look for the Ollama icon in your system tray. If it is not there, open the Start menu, search "Ollama", and launch it.

### Step 2 — Pull the model

Open a Command Prompt (does not need to be in any specific folder) and run:

```
ollama pull llama3.1:8b
```

You will see a progress bar:
```
pulling manifest
pulling 8934d96d3f08... 100% ████████████████████ 4.7 GB
pulling f7b2c4b1daf3...  100% ████████████████████  1.5 KB
verifying sha256 digest
writing manifest
success
```

This download can take 10–45 minutes depending on your internet speed. Do not close the terminal during the download.

### Step 3 — Verify the model is available

```
ollama list
```

Expected output (date will differ):
```
NAME            ID              SIZE    MODIFIED
llama3.1:8b     42182419e950    4.7 GB  2 minutes ago
```

### Alternative: Using a smaller model

If 4.7 GB is too large or your machine only has 8 GB RAM, you can use the lighter `llama3.2:3b` model (2.0 GB):

```
ollama pull llama3.2:3b
```

Then update the model name in the backend. Open `backend\core\llm_engine.py` and change line 26:
```python
# From:
MODEL = os.environ.get("AUDITOR_MODEL", "llama3.1:8b")

# To:
MODEL = os.environ.get("AUDITOR_MODEL", "llama3.2:3b")
```

The smaller model is faster but produces lower-quality parameter extraction and compliance reasoning.

---

## 10. Run the Application

The application has two parts that run simultaneously: the backend API server and the frontend development server. You need **two separate Command Prompt windows** open at the same time.

### Terminal 1 — Start the Backend

1. Open a Command Prompt.
2. Navigate to the project:
   ```
   cd %USERPROFILE%\Downloads\ai-spec-analyzer
   ```
3. Activate the virtual environment:
   ```
   backend\venv\Scripts\activate
   ```
4. Start the backend server:
   ```
   uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
   ```

You should see:
```
INFO:     Will watch for changes in these directories: [...]
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
INFO:     Started reloader process [...]
INFO:     Started server process [...]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
```

**Do not close this window.** The backend must stay running while you use the application.

### Terminal 2 — Start the Frontend

1. Open a **second** Command Prompt.
2. Navigate to the frontend folder:
   ```
   cd %USERPROFILE%\Downloads\ai-spec-analyzer\frontend
   ```
3. Start the development server:
   ```
   npm run dev
   ```

You should see:
```
  VITE v5.x.x  ready in 1234 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.x.x:5173/
  ➜  press h + enter to show help
```

**Do not close this window either.**

### Open the Application

Open your web browser (Chrome, Firefox, or Edge) and go to:

```
http://localhost:5173
```

The AI Spec Analyzer interface will load.

---

## 11. Verify Everything Works

Run through this checklist after starting both servers:

**Backend health check:**
Open your browser and go to `http://localhost:8000/health`

Expected response:
```json
{"status": "ok"}
```

**Frontend loads:**
Go to `http://localhost:5173`. You should see the dark header bar with "AI Spec Analyzer" and the file upload area.

**End-to-end test:**
1. Upload a PDF or DOCX specification file in the "Specifications" drop zone.
2. Upload a PDF or DOCX vendor offer file in the "Vendor Offers" drop zone.
3. Click **"Analyse Documents"**.
4. Wait 30–120 seconds (the LLM runs locally — it takes time).
5. A compliance table should appear.

If the table appears, everything is working correctly.

---

## 12. Common Errors and Fixes

### Backend Errors

---

**Error:** `ModuleNotFoundError: No module named 'langchain_ollama'`

**When it occurs:** When starting the backend with `uvicorn`.

**Cause:** The `langchain-ollama` package was not installed.

**Fix:**
```
backend\venv\Scripts\activate
pip install langchain-ollama
```

---

**Error:** `ModuleNotFoundError: No module named 'pdfplumber'`

**When it occurs:** When the backend tries to parse a PDF file.

**Cause:** `pdfplumber` was not installed.

**Fix:**
```
backend\venv\Scripts\activate
pip install pdfplumber
```

---

**Error:** `ModuleNotFoundError: No module named 'chardet'`

**Cause:** `chardet` (encoding detection) was not installed.

**Fix:**
```
pip install chardet
```

---

**Error:** `ModuleNotFoundError: No module named 'openpyxl'`

**Cause:** `openpyxl` (Excel parsing) was not installed.

**Fix:**
```
pip install openpyxl
```

---

**Error:** `ERROR: Could not find a version that satisfies the requirement langchain==0.0.339`

**When it occurs:** During `pip install -r backend\requirements.txt` if using an old requirements file.

**Cause:** The old requirements.txt pinned an extremely old LangChain version that is no longer available on PyPI.

**Fix:** Ensure you are using the updated `requirements.txt` from this repository, which uses flexible version ranges (`>=`) rather than exact pins.

---

**Error:** `Address already in use` or `[WinError 10048] Only one usage of each socket address`

**When it occurs:** When starting the backend server.

**Cause:** Port 8000 is already in use by another process (possibly a previous instance of the backend).

**Fix:**
1. Find the process using port 8000:
   ```
   netstat -ano | findstr :8000
   ```
2. Note the PID (the last number in the output, e.g., `12345`).
3. Kill that process:
   ```
   taskkill /PID 12345 /F
   ```
4. Start the backend again.

---

**Error:** `httpx.ConnectError: All connection attempts failed` or the UI shows "Analysis failed"

**When it occurs:** During document analysis — after clicking Analyse.

**Cause:** The backend cannot reach Ollama. Either Ollama is not running, or the model has not been pulled.

**Fix:**
1. Open a Command Prompt and run:
   ```
   ollama list
   ```
   If the output shows `llama3.1:8b`, Ollama has the model. If not, run `ollama pull llama3.1:8b`.

2. Check Ollama is running:
   ```
   curl http://localhost:11434
   ```
   If you get "Connection refused", launch Ollama from the Start menu.

---

**Error:** Analysis hangs indefinitely (spinning for more than 5 minutes)

**Cause:** The LLM is running, but it is extremely slow because:
- Your machine has less than 16 GB RAM and the model is partially swapped to disk.
- Too many browser tabs or applications are competing for memory.

**Fix:**
1. Close all unnecessary applications and browser tabs.
2. Wait up to 10 minutes for the first analysis (subsequent ones are faster because the model stays loaded in memory).
3. If it consistently takes more than 5 minutes per document, consider switching to `llama3.2:3b` as described in Section 9.

---

**Error:** `pydantic_core._pydantic_core.ValidationError` in backend logs

**When it occurs:** During parameter extraction from LLM output.

**Cause:** The LLM produced malformed JSON that did not match the expected schema.

**Fix:** This is handled automatically — the backend retries up to 3 times with different prompt strategies. If it fails all retries, that extraction chunk is skipped and the table will have fewer rows. You can re-run the analysis using the **Re-Analyse** button in the UI without re-uploading files.

---

### Frontend Errors

---

**Error:** `npm install` fails with `ERESOLVE unable to resolve dependency tree`

**Cause:** A package version conflict in node_modules.

**Fix:**
```
cd frontend
rmdir /s /q node_modules
del package-lock.json
npm install
```

---

**Error:** `Error: ENOENT: no such file or directory, open '...\vite.config.js'`

**Cause:** You ran `npm run dev` from the wrong folder.

**Fix:** Make sure you are inside the `frontend` folder:
```
cd %USERPROFILE%\Downloads\ai-spec-analyzer\frontend
npm run dev
```

---

**Error:** Browser shows "This site can't be reached" at `http://localhost:5173`

**Cause:** The frontend server is not running.

**Fix:** In Terminal 2, make sure you ran `npm run dev` and saw the "VITE ready" message. If the terminal shows an error, see the error-specific fix above.

---

**Error:** Browser shows blank white page or "Network Error" after clicking Analyse

**Cause:** The frontend cannot reach the backend API.

**Fix:**
1. Confirm the backend is running — Terminal 1 should show "Uvicorn running".
2. Go to `http://localhost:8000/health` in your browser. If you get a connection error, the backend is not running — go back to Terminal 1.
3. Check that you are using `http://localhost:5173` for the frontend (not another port).

---

**Error:** `recharts` charts not appearing after analysis completes

**Cause:** The `recharts` package is not installed.

**Fix:**
```
cd frontend
npm install recharts
```

---

### Ollama Errors

---

**Error:** `Error: model 'llama3.1:8b' not found, try pulling it first`

**Fix:**
```
ollama pull llama3.1:8b
```

---

**Error:** `Error: unable to load model: out of memory`

**Cause:** Not enough RAM to load the 4.7 GB model.

**Fix:** Switch to the 3B model:
```
ollama pull llama3.2:3b
```
Then update `backend\core\llm_engine.py` line 26 to use `"llama3.2:3b"`.

---

**Error:** Ollama is running but `curl http://localhost:11434` returns nothing

**Fix:** Restart Ollama. Right-click the system tray icon and choose "Quit", then relaunch Ollama from the Start menu.

---

## 13. Maintenance Manual

This section covers how to keep the application running reliably over time — updating dependencies, managing the AI model, and handling the operational aspects of the system.

---

### 13.1 Understanding What Needs Maintenance

The application has four independently maintained components:

| Component | What it is | Maintenance frequency |
|---|---|---|
| Python backend | FastAPI app + LangChain | Monthly |
| React frontend | Vite + React SPA | Monthly |
| Ollama runtime | Local AI inference server | As needed |
| AI model (`llama3.1:8b`) | LLM weights file | As needed |

---

### 13.2 Updating Python Dependencies

Over time, security vulnerabilities are discovered in Python packages. Keep them updated.

**Check for outdated packages:**
```
backend\venv\Scripts\activate
pip list --outdated
```

This shows every package that has a newer version available.

**Update all packages:**
```
pip install --upgrade -r backend\requirements.txt
```

**Update a single package (e.g., fastapi):**
```
pip install --upgrade fastapi
```

**After updating, regenerate the requirements file to record exact versions:**
```
pip freeze > backend\requirements_pinned.txt
```

Keep `requirements.txt` as the flexible install file (uses `>=` ranges) and `requirements_pinned.txt` as a snapshot of what is currently installed. If an update breaks something, you can restore the exact previously-working versions:
```
pip install -r backend\requirements_pinned.txt
```

**Testing after updates:**
After updating, always restart the backend and run an end-to-end test (upload a spec + offer and confirm the table appears).

---

### 13.3 Updating JavaScript Dependencies

**Check for outdated packages:**
```
cd frontend
npm outdated
```

**Update all packages to their latest compatible versions:**
```
npm update
```

**Update a package to its latest major version (e.g., recharts):**
```
npm install recharts@latest
```

> **Caution with major version updates:** Major version bumps (e.g., `recharts` v3 → v4) often have breaking API changes. Test the application thoroughly after any major update. If something breaks, revert:
> ```
> npm install recharts@3
> ```

**Audit for security vulnerabilities:**
```
npm audit
```

This shows any packages with known security issues. To auto-fix low-risk ones:
```
npm audit fix
```

Do not run `npm audit fix --force` without reading what it changes — it can make breaking API changes.

---

### 13.4 Updating Ollama

Ollama updates frequently with performance improvements and bug fixes.

**Check current version:**
```
ollama --version
```

**Update Ollama:**
Download and run the latest installer from **https://ollama.com/download**. The installer upgrades the existing installation in place. Your downloaded models are preserved.

**Verify after update:**
```
ollama list
ollama run llama3.1:8b "Say hello"
```

The second command runs a quick test — you should get a short text response within 30 seconds.

---

### 13.5 Updating the AI Model

Ollama releases updated versions of models periodically (improved weights, better instruction following).

**Check if a newer version is available:**
Go to **https://ollama.com/library/llama3.1** and check the latest tag.

**Pull the latest version of the model:**
```
ollama pull llama3.1:8b
```

If a newer manifest is available, Ollama will download only the changed layers. If already up to date, it prints:
```
pulling manifest
status: already up to date
```

**Switch to a different model entirely:**

The application is not hard-coded to `llama3.1:8b`. You can change the model by setting an environment variable before starting the backend, without touching any code:

On Windows (Command Prompt):
```
set AUDITOR_MODEL=llama3.2:3b
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Or permanently, by editing `backend\core\llm_engine.py`, line 26:
```python
MODEL = os.environ.get("AUDITOR_MODEL", "llama3.1:8b")
# Change "llama3.1:8b" to any model name from https://ollama.com/library
```

**Remove old models to free disk space:**
```
ollama list
ollama rm llama3.1:8b
```

> Only remove a model you are no longer using.

---

### 13.6 Managing Uploaded Files

When the backend processes documents, it writes them to `backend\uploads\`. These accumulate over time.

**Check the size of uploaded files:**
```
cd backend\uploads
dir
```

**Clean up old uploads:**
The uploads folder only contains temporary processing artifacts — the actual analysis results are in the browser. It is safe to delete all files in this folder at any time:
```
del backend\uploads\*.*
```

**Automating cleanup (optional):**
If the tool is used heavily, set up a scheduled task to clean the folder weekly. Open Task Scheduler (`taskschd.msc`), create a new basic task, set the trigger to Weekly, and set the action to:
```
cmd.exe /c del /q "C:\path\to\ai-spec-analyzer\backend\uploads\*.*"
```

---

### 13.7 Updating the Application Code

To pull the latest code changes from GitHub:

```
cd %USERPROFILE%\Downloads\ai-spec-analyzer
git pull origin main
```

If there are new Python dependencies:
```
backend\venv\Scripts\activate
pip install -r backend\requirements.txt
```

If there are new JavaScript dependencies:
```
cd frontend
npm install
```

Then restart both servers (see Section 10).

**If `git pull` fails with "merge conflict":**

This means you have local file changes that conflict with the incoming changes. The safest fix for a non-developer is:
```
git stash
git pull origin main
git stash pop
```

`git stash` temporarily saves your local changes, `git pull` applies the latest code, and `git stash pop` reapplies your saved changes. If conflicts remain, they will be marked in the affected files with `<<<<<<< HEAD` markers — resolve them manually and then:
```
git add .
git commit -m "Resolved merge conflicts"
```

---

### 13.8 Changing the AI Model Context Window

If you are analyzing very long documents (100+ pages) and the extraction quality is poor, the LLM may be truncating content. Increase the context window:

Open `backend\core\llm_engine.py`, line 27:
```python
NUM_CTX = int(os.environ.get("AUDITOR_NUM_CTX", 16384))
```

Change `16384` to `32768` (32K tokens). This doubles memory usage per request.

You can also set this via environment variable without editing code:
```
set AUDITOR_NUM_CTX=32768
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

---

### 13.9 Performance Tuning

**Speed up extraction on multi-core machines:**

The backend auto-detects CPU cores and uses `n-1` threads. You can override:
```
set AUDITOR_NUM_THREAD=8
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

**Reduce analysis time for simple documents:**

Decrease the chunk size (smaller chunks = more LLM calls but each is faster):
```
set AUDITOR_CHUNK_CHARS=3000
```

Or increase chunk size to reduce the number of LLM calls (faster overall if the model has a large context window):
```
set AUDITOR_CHUNK_CHARS=8000
```

**Enable GPU acceleration (NVIDIA only):**

If your machine has an NVIDIA GPU with 6+ GB VRAM, Ollama automatically uses it for GPU-accelerated inference — no configuration needed. You can confirm it is using the GPU:
```
ollama ps
```

If the `PROCESSOR` column shows `GPU`, inference is accelerated.

---

### 13.10 Backing Up the Application

The application itself is stateless — all analysis results are displayed in the browser and not stored on disk. The only things to back up are:

1. **The source code** — covered by the GitHub repository. As long as you have pushed your local changes, the code is backed up.
2. **The virtual environment** — these are reproducible from `requirements.txt`. No need to back up `backend\venv`.
3. **node_modules** — reproducible from `package.json` via `npm install`. No need to back up.
4. **The Ollama model** — stored in `C:\Users\<username>\.ollama\models`. This is 4.7 GB. Back it up if your internet connection is slow and you cannot afford a re-download. Otherwise, re-pull it with `ollama pull llama3.1:8b`.

**Push your latest code changes to GitHub:**
```
git add .
git commit -m "description of changes"
git push origin main
```

---

### 13.11 Starting Fresh (Full Reset)

If the environment becomes corrupted and you want to start from scratch:

**Reset Python environment only:**
```
cd ai-spec-analyzer
rmdir /s /q backend\venv
python -m venv backend\venv
backend\venv\Scripts\activate
pip install -r backend\requirements.txt
```

**Reset JavaScript environment only:**
```
cd frontend
rmdir /s /q node_modules
del package-lock.json
npm install
```

**Reset everything (nuclear option):**
Delete the entire project folder and re-clone:
```
cd %USERPROFILE%\Downloads
rmdir /s /q ai-spec-analyzer
git clone https://github.com/prakriti31/ai-spec-analyzer.git
```

Then follow this guide from Section 7 onwards. The Ollama model does not need to be re-downloaded unless you deleted `C:\Users\<username>\.ollama`.

---

### 13.12 Monitoring for Problems

**Watch backend logs:**
The backend prints detailed logs to Terminal 1. Watch for:
- `❌` — an error in parsing or analysis
- `⚠️` — a warning (usually empty content or encoding fallbacks)
- `✅` — successful operations

A healthy analysis run looks like:
```
✅ Parsed: spec.pdf  (18,432 chars)
✅ Parsed: vendor_offer.pdf  (9,847 chars)
```

**Common warning meanings:**

| Log message | Meaning | Action |
|---|---|---|
| `⚠️ Empty content after parsing: X.pdf` | The PDF has no extractable text (it is a scanned image, not text-based) | Use an OCR tool to convert it first |
| `⚠️ All encodings failed for X.csv` | The CSV has an unusual character encoding | Re-save the file as UTF-8 in Excel before uploading |
| `⚠️ LLM extraction returned no parameters` | The LLM could not find structured parameters in the document chunk | The document may not contain tabular parameter data; check the document manually |
| `JSON decode error` | The LLM produced invalid JSON | Auto-retried; if persistent, try with a different/larger model |

---

### 13.13 Sharing the Application with Other Users on Your Network

While the frontend is running (`npm run dev`), you can share it with colleagues on the same local network using the Network URL shown in the Vite output:

```
➜  Network: http://192.168.1.50:5173/
```

Other users on the same network can open this URL in their browser. They will use your machine as the server — all AI processing runs on your computer.

> **Note:** Make sure your Windows Firewall allows inbound connections on ports 5173 and 8000. If prompted by Windows Firewall when starting the servers, click "Allow access".

---

### 13.14 Environment Variable Reference

All tunable parameters can be set as environment variables (in Command Prompt before starting the backend):

| Variable | Default | Description |
|---|---|---|
| `AUDITOR_MODEL` | `llama3.1:8b` | Ollama model name to use |
| `AUDITOR_NUM_CTX` | `16384` | LLM context window in tokens |
| `AUDITOR_NUM_PREDICT` | `8192` | Maximum tokens to generate per call |
| `AUDITOR_NUM_THREAD` | `CPU count - 1` | CPU threads for Ollama inference |
| `AUDITOR_FUZZY_THRESHOLD` | `0.65` | Similarity threshold for parameter name matching |
| `AUDITOR_FUZZY_CELL_MIN` | `0.60` | Similarity threshold for cell value matching |
| `AUDITOR_EXTRACT_RETRIES` | `3` | Retry attempts for failed LLM extractions |
| `AUDITOR_COMPLIANCE_BATCH` | `20` | Number of rows per LLM compliance batch |
| `AUDITOR_CHUNK_CHARS` | `5000` | Characters per document chunk for extraction |

**Setting multiple variables at once (Windows Command Prompt):**
```
set AUDITOR_MODEL=llama3.2:3b
set AUDITOR_NUM_CTX=32768
set AUDITOR_NUM_THREAD=6
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

**Setting variables permanently** (survives terminal restarts):
Use Windows System Environment Variables. Press `Win + R`, type `sysdm.cpl`, press Enter. Go to **Advanced → Environment Variables**, click **New** under "User variables", and add each variable.

---

*End of Setup & Maintenance Guide*

*Repository: https://github.com/prakriti31/ai-spec-analyzer*
