# AI Spec Analyzer — Operational & Technical Documentation

**Project:** AI-Powered Vendor Compliance Analyzer  
**Organization:** John Cockerill  
**Author:** Prakriti Sharma  
**Last Updated:** April 2026

---

## Table of Contents

1. [Project Objective](#1-project-objective)
2. [Technology Stack](#2-technology-stack)
3. [Why These Technologies Were Chosen](#3-why-these-technologies-were-chosen)
4. [Project Structure](#4-project-structure)
5. [Setup & Installation](#5-setup--installation)
6. [Architecture Overview](#6-architecture-overview)
7. [Core Functionalities](#7-core-functionalities)
   - 7.1 [Document Parsing](#71-document-parsing)
   - 7.2 [Parameter Extraction (LLM Engine)](#72-parameter-extraction-llm-engine)
   - 7.3 [Spec-Driven Table Construction](#73-spec-driven-table-construction)
   - 7.4 [Compliance Checking](#74-compliance-checking)
   - 7.5 [Multi-Device Analysis](#75-multi-device-analysis)
   - 7.6 [Compliance Scoring & Recommendations](#76-compliance-scoring--recommendations)
   - 7.7 [AI Chat Q&A](#77-ai-chat-qa)
   - 7.8 [Table Filtering](#78-table-filtering)
   - 7.9 [Mandatory Parameter Weighting](#79-mandatory-parameter-weighting)
   - 7.10 [Compliance Radar Chart](#710-compliance-radar-chart)
   - 7.11 [Re-Analyse Without Re-Upload](#711-re-analyse-without-re-upload)
   - 7.12 [PDF Report Export](#712-pdf-report-export)
   - 7.13 [Excel Vendor Input Template Export](#713-excel-vendor-input-template-export)
8. [Frontend Components](#8-frontend-components)
9. [Backend API Reference](#9-backend-api-reference)
10. [Data Flow — End to End](#10-data-flow--end-to-end)
11. [LLM Prompting Strategy](#11-llm-prompting-strategy)
12. [Known Design Decisions & Trade-offs](#12-known-design-decisions--trade-offs)
13. [Configuration Reference](#13-configuration-reference)

---

## 1. Project Objective

John Cockerill engineers regularly receive technical specification documents (defining what equipment must do) and vendor quotation/offer documents (defining what vendors propose to supply). Comparing these manually is time-consuming, error-prone, and produces inconsistent results depending on who does the review.

**The AI Spec Analyzer solves this problem by:**

- Accepting any number of specification PDFs and vendor offer PDFs as input
- Automatically extracting every technical parameter from the specification
- Looking up each parameter in every vendor offer
- Determining whether each vendor SATISFIES, DOES NOT SATISFY, or did NOT SPECIFY each requirement
- Scoring each vendor with a weighted compliance percentage
- Generating a written audit conclusion and procurement recommendation
- Allowing engineers to ask follow-up questions about the analysis in plain English
- Exporting professional PDF audit reports and Excel input templates

The system is designed to handle real John Cockerill procurement documents — multi-device specs (e.g. RE001, RE002 in a single PDF), multi-vendor comparison, and technical domains including pyrometers, instrumentation, and industrial process equipment.

---

## 2. Technology Stack

### Frontend
| Technology | Version | Role |
|---|---|---|
| React | 18.2.0 | UI framework |
| Vite | 5.0.0 | Build tool and dev server |
| Tailwind CSS | 3.3.5 | Utility-first styling |
| Recharts | 3.8.1 | Radar and bar charts |
| Lucide React | 0.292.0 | Icon library |
| react-dropzone | 14.2.3 | Drag-and-drop file uploads |
| jsPDF | 2.5.2 | PDF generation in browser |
| jspdf-autotable | 3.8.4 | Table rendering in PDF |
| xlsx (SheetJS) | 0.18.5 | Excel file generation |
| framer-motion | 10.16.4 | Animations |
| clsx + tailwind-merge | 2.0.0 | Conditional class utilities |

### Backend
| Technology | Version | Role |
|---|---|---|
| Python | 3.10+ | Runtime language |
| FastAPI | 0.104.1 | Web framework and API server |
| Uvicorn | 0.24.0 | ASGI server |
| LangChain (Ollama) | 0.0.339 | LLM orchestration |
| Ollama | Local | LLM inference runtime |
| llama3.1:8b | — | Language model for extraction and analysis |
| pdfplumber | — | Structured PDF table extraction |
| pypdf | — | PDF text fallback parser |
| python-docx | 1.1.0 | DOCX parsing |
| openpyxl | — | XLSX parsing |
| chardet | — | Encoding detection for text files |
| Pydantic | v1 | Request/response schema validation |
| pandas | 2.1.3 | Data manipulation |

---

## 3. Why These Technologies Were Chosen

### React + Vite
React was chosen because the UI has highly interactive stateful components — file uploaders, expandable device sections, live filter buttons, mandatory-param toggles, and a chat interface. These all need fine-grained local state and efficient re-rendering. Vite was chosen over Create React App because it provides near-instant Hot Module Replacement, sub-second cold starts, and native ES module support. The development experience is significantly faster.

### Tailwind CSS
The design required precise control over spacing, color, typography, and responsive breakpoints without writing custom CSS files. Tailwind's utility classes allow the entire design to live in JSX, making it easier to iterate rapidly. The dark-header / light-body professional aesthetic (using `#0D1117` and orange accents) is straightforwardly expressed with Tailwind without needing a UI kit.

### FastAPI
FastAPI was chosen over Flask or Django REST Framework for three reasons:
1. **Native async support** — file decoding and LLM calls can be I/O-bound; async avoids blocking the server thread.
2. **Pydantic-based validation** — request bodies are automatically validated and typed, reducing boilerplate.
3. **Auto-generated OpenAPI docs** — useful for debugging API contracts without a separate client.

### Ollama + llama3.1:8b (Local LLM)
The entire AI layer runs locally using Ollama with the `llama3.1:8b` model. This was a deliberate decision for:
- **Data privacy** — John Cockerill specification documents may be commercially sensitive. Running locally ensures no data leaves the machine.
- **No API costs** — no per-token cloud fees during development or usage.
- **Offline operation** — can be used on-site without internet access.
- `llama3.1:8b` is the best balance of quality and speed for an 8B model; it handles structured JSON output reliably and has strong technical domain knowledge.

### LangChain
LangChain provides the `OllamaLLM` wrapper, `PromptTemplate`, and `JsonOutputParser` used throughout the engine. It allows prompt construction, LLM invocation, and output parsing to be composed cleanly. The prompts can be swapped to any other provider (OpenAI, Claude, etc.) by changing the LLM object, making the system model-agnostic.

### pdfplumber
PDFs are the primary document format in industrial procurement. `pdfplumber` extracts structured tables from PDFs as lists of rows/cells — critical for spec sheets where parameters live in two-column tables. Raw text extraction loses the structure; table extraction preserves the key-value relationship. `pypdf` is used as a fallback for PDFs that don't have extractable tables.

### jsPDF + jspdf-autotable
Client-side PDF generation means the report is produced instantly in the browser without a round-trip to the server. `jspdf-autotable` handles multi-page compliance tables with frozen column headers, color-coded cells, and dynamic column widths — capabilities that would require a full PDF rendering engine server-side.

### Recharts
Recharts provides production-ready `RadarChart` and `BarChart` components with smooth SVG rendering, custom tooltips, and responsive containers. It integrates naturally with React state — the chart re-renders whenever the analysis result changes.

### xlsx (SheetJS)
SheetJS is the only reliable client-side Excel generation library for JavaScript. It produces native `.xlsx` files with proper sheet structure, column widths, and frozen panes — all without a server call.

---

## 4. Project Structure

```
ai-spec-analyzer/
│
├── frontend/                        # React/Vite SPA
│   ├── src/
│   │   ├── App.jsx                  # Root component, state owner, all handlers
│   │   ├── main.jsx                 # React entry point
│   │   ├── index.css                # Global styles, animations, Tailwind directives
│   │   └── components/
│   │       ├── Navbar.jsx           # Top navigation bar
│   │       ├── FileUploader.jsx     # Drag-drop upload panel
│   │       ├── DeviceSection.jsx    # Per-device result card
│   │       ├── ComparisonTable.jsx  # Parameter compliance table
│   │       ├── VendorRadarChart.jsx # Cross-vendor radar/bar chart
│   │       └── Chatbox.jsx          # AI Q&A chat interface
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── package.json
│
├── backend/
│   ├── main.py                      # FastAPI app, endpoints, file handling
│   ├── requirements.txt
│   └── core/
│       ├── document_parser.py       # Multi-format document text extraction
│       ├── llm_engine.py            # LLM extraction, compliance, scoring, chat
│       └── pdf_exporter.py          # (Legacy) server-side PDF helper
│
├── docs/                            # Sample spec/offer documents for testing
├── .gitignore
└── DOCUMENTATION.md                 # This file
```

---

## 5. Setup & Installation

### Prerequisites
- Node.js 18+ and npm
- Python 3.10+
- [Ollama](https://ollama.ai) installed and running
- llama3.1:8b model pulled: `ollama pull llama3.1:8b`

### Backend Setup

```bash
cd ai-spec-analyzer/backend

# Create and activate virtual environment
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload --port 8000
```

The backend starts at `http://localhost:8000`. Visit `http://localhost:8000/docs` for the interactive API explorer.

### Frontend Setup

```bash
cd ai-spec-analyzer/frontend

# Install dependencies
npm install

# Start development server
npm run dev
# Opens at http://localhost:5173

# Build for production
npm run build
# Output in frontend/dist/
```

### Ollama (LLM Runtime)

```bash
# Install Ollama from https://ollama.ai
# Pull the required model
ollama pull llama3.1:8b

# Ollama runs as a background service on port 11434
# The backend connects to it automatically via LangChain
```

### Environment Variables (Optional)

The LLM engine reads these environment variables with sensible defaults:

| Variable | Default | Description |
|---|---|---|
| `AUDITOR_MODEL` | `llama3.1:8b` | Ollama model name |
| `AUDITOR_NUM_CTX` | `16384` | Context window size (tokens) |
| `AUDITOR_NUM_PREDICT` | `8192` | Max output tokens per call |
| `AUDITOR_NUM_THREAD` | CPU count − 1 | Inference thread count |
| `AUDITOR_FUZZY_THRESHOLD` | `0.65` | Similarity threshold for name normalization |
| `AUDITOR_FUZZY_CELL_MIN` | `0.60` | Minimum score for fuzzy value lookup |
| `AUDITOR_EXTRACT_RETRIES` | `3` | LLM retry count on JSON parse failure |
| `AUDITOR_COMPLIANCE_BATCH` | `20` | Parameters per LLM compliance batch |
| `AUDITOR_CHUNK_CHARS` | `5000` | Characters per document chunk |

---

## 6. Architecture Overview

```
Browser (React SPA)
        │
        │  HTTP POST with base64-encoded files
        ▼
FastAPI  ── /api/analyze-multi ──▶  decode_and_parse()
                                          │
                                          ▼
                                   document_parser.py
                                   (PDF → structured text)
                                          │
                                          ▼
                                    llm_engine.py
                                   ┌──────────────────────────────────┐
                                   │  1. extract_parameters() × docs  │
                                   │     spec → spec_extract_prompt    │
                                   │     offer → device_extract_prompt │
                                   │                                   │
                                   │  2. normalize_parameter_names()   │
                                   │     (fuzzy deduplication)         │
                                   │                                   │
                                   │  3. build_comparison_table_multi()│
                                   │     (spec drives rows)            │
                                   │                                   │
                                   │  4. check_all_compliance()        │
                                   │     rule-based → LLM fallback     │
                                   │                                   │
                                   │  5. generate_device_conclusion()  │
                                   │     scores + pros/cons + LLM text │
                                   │                                   │
                                   │  6. generate_overall_conclusion() │
                                   └──────────────────────────────────┘
                                          │
                                          ▼
                             JSON response → React renders
                             DeviceSection × N + VendorRadarChart
                             + Chatbox + PDF/Excel export buttons
```

**Key architectural principle:** All AI inference runs locally (Ollama). No data leaves the machine.

---

## 7. Core Functionalities

### 7.1 Document Parsing

**File:** `backend/core/document_parser.py`  
**Entry point:** `parse_document(file_path) → str`

Every uploaded file — regardless of format — is converted to clean plain text before the LLM sees it. The parser handles five formats:

#### PDF (most important)
PDFs are parsed in two passes per page:

**Pass 1 — Structured table extraction (pdfplumber)**
```python
tables = page.extract_tables()
for table in tables:
    for row in table:
        if len(cells) == 2:
            line = f"{cells[0]}: {clean_cell_value(cells[0], cells[1])}"
```
Tables are converted to `"Parameter: Value"` lines — exactly the format the LLM expects.

**`_clean_cell_value()` — Deduplication fix**  
pdfplumber sometimes captures the same text in both the table cell and the surrounding text region, producing:
```
Max Operating Zone Temperature: Max Operating Zone Temperature: 1200 °C
```
`_clean_cell_value()` detects when the value starts with the key text and strips it:
```python
if val_stripped.lower().startswith(key_stripped.lower()):
    return val_stripped[len(key_stripped):].lstrip(':').strip()
```

**Pass 2 — Plain text (non-table content)**  
Any text not already captured by table extraction is appended. A `table_strings` set prevents duplication between passes.

**Fallback:** If pdfplumber is unavailable, `pypdf` extracts raw text. No table structure, but still usable.

#### CSV / TSV
- Encoding is detected with `chardet` (tries 7 encodings in sequence)
- Delimiter is auto-detected by counting separators in first 4096 bytes
- Converted to `"key: value"` lines (or `"key: val1 | val2"` for wide tables)

#### DOCX
- `python-docx` extracts paragraph text
- Joined with newlines

#### XLSX
- `openpyxl` reads each sheet in data-only mode
- Each row becomes a `" | "` separated string

#### Text Sanitization
After parsing, `sanitise_text()` in `llm_engine.py` normalizes Unicode characters (°, µ, ×, ±, etc.) to ASCII equivalents and collapses excessive whitespace. This prevents encoding errors inside the LLM context.

---

### 7.2 Parameter Extraction (LLM Engine)

**File:** `backend/core/llm_engine.py`  
**Key functions:** `extract_parameters()`, `_extract_from_chunk()`, `_split_into_chunks()`

#### Chunking
Large documents are split into 5,000-character chunks (line-boundary-safe) so the LLM never sees a truncated context. Each chunk is processed independently and results are merged.

```python
def _split_into_chunks(text, max_chars=CHUNK_CHARS):
    # Split on newline boundaries, never mid-line
    # Returns list of text blocks each ≤ max_chars
```

#### Three Extraction Prompt Modes

The engine uses different prompts depending on the document type:

**1. `spec_extract_prompt` — for specification documents**  
Used when extracting parameters from a spec file (`is_spec=True`). This prompt is the most aggressive:
- Tells the LLM this is a REQUIREMENTS document
- Explicitly instructs it to keep `YES`, `NO`, `NONE`, `By Vendor`, `Perpendicular`, `Multiwave` values — do not treat them as empty
- Extracts every row from "TECHNICAL SPECIFICATION" style tables
- Result: row count matches the full spec datasheet

**2. `device_extract_prompt` — for vendor offers (device-scoped)**  
Used when extracting from a vendor offer for a known target device (`device_hint="RE001"`):
- Instructs the LLM to search for the target device section, tag, or model code
- If exact match found: extract only that device's parameters
- If no exact match: find the closest matching product
- Never mixes parameters from different devices
- Shared certifications (CE, FM, RoHS) that apply to all devices may be included

**3. `extract_prompt` — generic fallback**  
Used in the legacy `/api/analyze` endpoint. General-purpose extraction with no device scoping.

#### Deduplication
After merging parameters from all chunks, duplicates (same parameter name, case-insensitive) are dropped. The first occurrence wins — which is typically from the most prominent section of the document.

#### Retry Logic
Each chunk extraction retries up to `EXTRACT_RETRIES` (default: 3) times on JSON parse failure or zero-parameter result. This handles LLM output instability.

#### The NONE Problem (fixed)
`"none"` was originally in the missing-value set, causing parameters like:
- `Analog Inputs (4-20mA): NONE`
- `Mounting Accessories: NONE`

to be treated as blank. This was wrong — `NONE` is a valid specification value. It was removed from `_MISSING_TOKENS` so these parameters appear correctly in the table and compliance is evaluated (NONE spec vs NONE offer = SATISFIES).

---

### 7.3 Spec-Driven Table Construction

**File:** `backend/core/llm_engine.py`  
**Function:** `build_comparison_table_multi()`

This is the core architectural principle: **the specification document defines the rows; vendor offers only fill in values.**

```python
# Only spec parameters become rows — never vendor params
for p in spec_params:
    canonical = name_mapping.get(p["name"], p["name"])
    if canonical.lower() not in canonical_seen:
        canonical_params.append(canonical)

columns = ["Parameter", "Specification"] + offer_files + ["Notes"]
```

For each canonical parameter, the function looks up the value in each document using a three-phase lookup:

**Phase 1 — Exact canonical match**  
After fuzzy name normalization, if two names map to the same canonical, they match directly.

**Phase 2 — Word-token containment (Phase 1.5)**  
Catches pairs like `"Temperature"` ↔ `"Operating Temperature"` that share all significant tokens (4+ characters) but fall below the fuzzy threshold:
```python
c_sig = {w for w in re.split(r'\W+', canonical.lower()) if len(w) >= 4}
# If all tokens of one name are a subset of the other → match
```

**Phase 3 — Fuzzy string similarity**  
SequenceMatcher ratio ≥ 0.60 (configurable via `AUDITOR_FUZZY_CELL_MIN`). Picks the highest-scoring candidate.

#### Parameter Name Normalization
Before table construction, all parameter names across all documents are normalized using `normalize_parameter_names()`:
- Groups names by fuzzy similarity (threshold 0.65)
- Each group gets a canonical name = the longest member (most descriptive)
- Creates a mapping: `{raw_name → canonical_name}`

This ensures `"Strip Temp Range"` and `"Nominal Strip Temperature Range"` map to the same table row.

---

### 7.4 Compliance Checking

**File:** `backend/core/llm_engine.py`  
**Function:** `check_all_compliance(rows, offer_files)`

Compliance is checked in two phases for efficiency:

#### Phase 1 — Rule-Based (fast, no LLM)

```python
def _rule_check_compliance(spec_val, vendor_val) → Optional[str]:
```

Rules applied in order:

| Condition | Result |
|---|---|
| Both missing | `NOT_SPECIFIED` |
| Spec missing, vendor has value | `INFORMATIONAL` |
| Spec present, vendor missing | `NOT_SPECIFIED` |
| Spec = "By Vendor" | `SATISFIES` (vendor's job to specify) |
| Exact string match (normalized) | `SATISFIES` |
| Spec value appears inside vendor string | `SATISFIES` |
| Vendor is a numeric range, spec is a point → point inside range | `SATISFIES` |
| Vendor is a range, spec is outside range (span ≥ 2) | `DOES_NOT_SATISFY` |
| Vendor uses slash notation (200ft/61m) — each part checked | `SATISFIES` or continue |
| Both single numbers, within 1% tolerance | `SATISFIES` |
| Foot-to-metre conversion, within 1% | `SATISFIES` |

All cases the rules can resolve are handled without an LLM call. Typically ~70-80% of cells are resolved by rules.

#### Phase 2 — LLM Batch (ambiguous cases)

Remaining cells are batched (20 per batch) and sent to the LLM with the compliance prompt:

```
VERDICT RULES:
- SATISFIES: vendor meets or exceeds spec
- DOES NOT SATISFY: vendor clearly cannot meet spec
- NOT SPECIFIED: spec or vendor value is missing
- INFORMATIONAL: spec has no requirement, vendor provides data
```

The prompt includes worked examples covering real edge cases from the domain:
- Temperature ranges, voltage ranges
- Unit conversions (ft vs m)
- Equivalent terminology (Multiwave vs Multi-Wavelength)
- Accessory model codes containing spec values

#### Range Fit Percentage
For parameters where the spec defines a numeric range:
```python
def _calc_range_fit_pct(spec_val, vendor_val) → Optional[float]:
```
- Spec range + vendor range → overlap / spec span × 100%
- Spec range + vendor point → 100% if inside, 0% if outside
- Not applicable if spec is not a range → returns None

This is shown as a small progress bar in the comparison table and blended into the compliance score.

---

### 7.5 Multi-Device Analysis

**File:** `backend/core/llm_engine.py`  
**Function:** `analyze_multi_device(specs, offers)`

When multiple spec files are uploaded (e.g., `RE001.pdf` and `RE002.pdf`), each is treated as a separate device:

1. **Device hint derivation:** `device_hint = os.path.splitext(spec_filename)[0]` → `"RE001"`
2. **Spec extraction:** Uses `spec_extract_prompt` (most aggressive)
3. **Per-spec vendor extraction:** Each vendor offer is extracted with `device_hint="RE001"` so the LLM focuses only on the RE001 section of a multi-device offer document
4. **Isolated name normalization:** Names are normalized per device, not globally. This keeps RE001's "Temperature Range" separate from RE002's "Temperature Range"
5. **Per-device compliance:** Each device gets its own comparison table, score, and conclusion
6. **Overall conclusion:** After all devices are processed, the overall conclusion LLM call summarizes across all devices

This handles the real-world scenario where a single vendor offer PDF contains data for RE001, RE002, RE003, RE004 in different sections, and the tool correctly partitions the extraction.

---

### 7.6 Compliance Scoring & Recommendations

**File:** `backend/core/llm_engine.py`  
**Function:** `generate_device_conclusion()`

#### Score Calculation
For each vendor:
```python
for row in rows:
    status = row[f"{vendor}_status"]
    fit_pct = row.get(f"{vendor}_range_fit")
    if fit_pct is not None:
        score_sum += fit_pct      # Partial credit for range parameters
    elif status == SATISFIES:
        score_sum += 100.0
    elif status == DOES_NOT_SATISFY:
        score_sum += 0.0
    # NOT_SPECIFIED is excluded from denominator
compliance_score = score_sum / count  # Only counted rows (not NOT_SPECIFIED)
```

This gives partial credit for range parameters — a vendor that covers 80% of the required temperature range scores 80 for that parameter, not 0.

#### Recommended Vendor
`best_vendor = max(compliance_scores, key=compliance_scores.get)`

The LLM is given the scores and mismatch list and asked to confirm or adjust the recommendation with technical reasoning. If the LLM call fails, the Python maximum is used as fallback.

#### Pros and Cons
```python
def _compute_vendor_pros_cons(rows, spec_file, offer_files):
    # SATISFIES → pros list (max 6 items)
    # DOES NOT SATISFY → cons list (as "param: spec=X, offered=Y")
    # NOT SPECIFIED → cons list (as "param: not provided")
```

Top 6 from each list are surfaced in the UI vendor analysis cards.

#### Score Tier Display

| Score | Tier | Color |
|---|---|---|
| ≥ 80% | Excellent | Emerald green |
| 55–79% | Acceptable | Amber |
| < 55% | Poor | Red |

---

### 7.7 AI Chat Q&A

**Backend:** `backend/core/llm_engine.py` — `answer_question()`  
**Frontend:** `frontend/src/components/Chatbox.jsx`  
**Endpoint:** `POST /api/chat`

After analysis, the Chatbox component allows engineers to ask natural-language questions about the results.

#### Context Building
The full analysis result is condensed into a structured text block:
```
OVERALL CONCLUSION: ...
VENDORS EVALUATED: VendorA, VendorB
=== DEVICE: RE001 ===
  Compliance — VendorA: 85.0%
  RECOMMENDED VENDOR: VendorA
  CONCLUSION: ...
  PARAMETER TABLE:
    Sensor type: spec=Multiwave | VendorA=Multi-Wavelength[SATISFIES] | VendorB=Single[DOES NOT SATISFY]
    ...
```
Table rows are capped at 60 per device to stay within the context window.

#### Chat LLM
A separate `_chat_llm` instance is used with:
- Temperature: 0.15 (slightly above zero for natural phrasing)
- Format: plain text (not JSON — this is conversational)
- Max output: 1024 tokens (concise answers)

The prompt instructs the LLM to answer only from the provided context and to cite specific parameter names, values, and compliance statuses.

#### Suggested Questions (pre-loaded)
1. Which vendor has the highest compliance score?
2. What are the most critical non-compliant parameters?
3. Which parameters does no vendor satisfy?
4. Summarise the key differences between the vendors.
5. Which vendor should I choose and why?

---

### 7.8 Table Filtering

**File:** `frontend/src/components/ComparisonTable.jsx`

Three filter modes are available above the comparison table:

| Filter | Shows |
|---|---|
| **Show All** | All rows (default) |
| **Non-Compliant** | Rows where any vendor has `DOES NOT SATISFY` |
| **Gaps Only** | Rows where any vendor has `NOT SPECIFIED` |

Each non-default filter button shows a count badge (red for non-compliant, amber for gaps). An empty-state message appears when no rows match. When filtered, a row count indicator shows "X of Y rows".

The filter is local React state — no backend call is required.

```jsx
const rows = nonEmpty.filter(row => {
  if (filter === 'non_compliant')
    return offerFiles.some(v => row[`${v}_status`] === 'DOES NOT SATISFY');
  if (filter === 'gaps')
    return offerFiles.some(v => row[`${v}_status`] === 'NOT SPECIFIED');
  return true;
});
```

---

### 7.9 Mandatory Parameter Weighting

**State:** `frontend/src/components/DeviceSection.jsx` — `mandatoryParams` (Set)  
**Display:** `ComparisonTable.jsx` — flag icon per row

Engineers can mark individual parameters as mandatory by clicking the orange flag icon (🚩) in the parameter column. This is a procurement-domain feature: a single failure on a mandatory parameter may disqualify a vendor regardless of overall score.

#### How It Works

1. `mandatoryParams` is a `Set` held in `DeviceSection` state
2. `onToggleMandatory(paramName)` adds or removes names from the set
3. `ComparisonTable` receives the set as a prop and:
   - Highlights mandatory rows with an orange outline
   - Colors the parameter name orange
   - Shows a count badge ("3 mandatory")
4. `DeviceSection` computes per-vendor critical failures:
```javascript
criticalFails[vendor] = rows.some(row =>
  mandatoryParams.has(row[paramKey]) &&
  row[`${vendor}_status`] === 'DOES NOT SATISFY'
);
```
5. Any vendor with a critical fail:
   - Gets a red **CRITICAL FAIL** badge on its score card (overrides BEST MATCH)
   - Triggers a red alert banner in the device section body
   - The conclusion box shows "Critical Fail Detected"

This state is local to each DeviceSection instance and resets if the page is refreshed or a new analysis is run.

---

### 7.10 Compliance Radar Chart

**File:** `frontend/src/components/VendorRadarChart.jsx`  
**Library:** Recharts — `RadarChart`, `BarChart`

The chart renders differently based on the number of spec files uploaded:

#### Radar Mode (3+ devices)
- One axis per device/spec
- One filled polygon per vendor
- Immediately shows which vendor is strong on some specs and weak on others
- Built with `<RadarChart>`, `<PolarGrid>`, `<PolarAngleAxis>`, `<PolarRadiusAxis>`, `<Radar>`
- `fillOpacity: 0.12` so overlapping polygons remain distinguishable

#### Bar Mode (1–2 devices)
- Horizontal bar chart (one bar per vendor)
- Clearer for single-device comparison than a radar with 1–2 axes
- Built with `<BarChart layout="vertical">`, `<Cell>` per bar for individual colors

#### Score Breakdown Table
Below both chart types, a tabular summary shows:
- Each vendor's score per device
- An average column (when multiple devices exist)
- Values colored green/amber/red by tier

Color palette (8 vendors supported): `orange, blue, emerald, violet, red, cyan, lime, pink`

---

### 7.11 Re-Analyse Without Re-Upload

**File:** `frontend/src/App.jsx`  
**State:** `lastPayload` — stores encoded file data after first analysis

After the first analysis completes, the encoded base64 file payload is stored in state:
```javascript
const payload = { specs: specsData, offers: offersData };
setLastPayload(payload);
await runAnalysis(payload, ...);
```

A **Re-Analyse** button appears in the results header bar. Clicking it calls `runAnalysis()` with the stored payload — skipping the file-reading step entirely. This is useful when:
- The backend is restarted and the user wants to re-run the same files
- The user wants to observe if analysis results are consistent (LLM is stochastic at temperature > 0)

The button shows a spinning icon during re-analysis and is disabled while running.

---

### 7.12 PDF Report Export

**File:** `frontend/src/App.jsx` — `handleDownloadPDF()`  
**Library:** jsPDF + jspdf-autotable  
**Format:** A3 Landscape

The PDF is generated entirely in the browser. Structure:

#### Page 1 — Cover
- Dark left accent panel with "CONFIDENTIAL" text
- Large title: "Technical Specification Compliance Report"
- 4 stat callouts: specifications count, vendors, total parameters, mismatches
- Vendor pill list with names

#### Page 2 — Executive Summary
- **Score matrix table:** Vendors as rows, devices as columns, scores colour-coded green/amber/red
- **Per-device recommendations table:** Device name, recommended vendor, top score, parameter count, mismatch count

#### Pages 3..N — Per-Device Analysis (one page set per spec file)
- Vendor score bars with ★ marking the recommended vendor
- Full parameter comparison table with:
  - Blue-highlighted Specification column
  - Colour-coded status text (green for SATISFIES, red for DOES NOT SATISFY)
  - Status text embedded in cells: `"Williamson Pro MW-20\n[SATISFIES]"`
  - Dynamic column widths based on vendor count
- **Pros/Cons table** — Compliant parameters (green) and discrepancies (red) per vendor
- Conclusion box with orange left accent stripe

#### Final Page — Rankings & Overall Recommendation
- Ranked vendor table sorted by average score (rank 1 highlighted in orange)
- Per-device score columns for cross-device comparison
- "Recommended For" column listing which devices each vendor won
- Strategic recommendation block in blue

#### Footer & Header
- Thin orange top rule + dark band header on every content page
- Footer with project name and page X of Y
- Cover page has no footer (intentional)

---

### 7.13 Excel Vendor Input Template Export

**File:** `frontend/src/App.jsx` — `handleDownloadExcel()`  
**Library:** SheetJS (xlsx)

The Excel template button (green, below the Analyze button) generates a pre-populated spreadsheet for manual vendor data collection:

```
compliance-template-YYYY-MM-DD.xlsx
├── Sheet: TS-425_PYRO_RE001   (one sheet per device)
│   ├── Row 1: [Parameter] [Specification] [VendorA] [VendorB] [Notes]  ← header
│   ├── Row 2: [Sensor type] [Multiwave] [] [] []                        ← data
│   ├── Row 3: [Power Supply] [120VAC]   [] [] []
│   └── ...  (all rows, vendor columns empty)
└── Sheet: Instructions
    ├── Column instructions for each column type
    ├── List of vendors that need to be filled in
    └── Generation timestamp
```

- **Parameter column:** Filled with all extracted parameter names
- **Specification column:** Filled with spec requirement values
- **Vendor columns:** Empty — for someone to fill in manually
- **Notes column:** Empty — optional remarks
- Column widths pre-set (36ch parameter, 30ch spec, 24ch per vendor)
- Header row and first column frozen for easy scrolling

Use case: sending the template to vendors for self-assessment, or for a procurement team member to fill in vendor datasheets manually before running the AI analysis.

---

## 8. Frontend Components

### `App.jsx` — Root State Owner

Holds all top-level state:
```javascript
specsFiles       // File objects from spec uploader
offersFiles      // File objects from offer uploader
isAnalyzing      // Boolean: analysis in progress
result           // Full analysis JSON from backend
error            // Error message string
stage            // Status message during analysis
lastPayload      // Stored base64 payload for re-run
```

Provides all handlers:
- `handleAnalyze()` — encodes files, stores payload, calls backend
- `handleReanalyze()` — re-sends stored payload
- `handleDownloadPDF()` — generates and saves PDF
- `handleDownloadExcel()` — generates and saves Excel template

Renders:
- Navbar (always)
- FileUploader × 2 (specs + offers)
- Workflow step indicators
- Analyze button + Re-Analyse button + Excel template button
- Error banner
- DeviceSection × N
- VendorRadarChart
- Overall conclusion block
- Chatbox

### `Navbar.jsx`
Static navigation. Shows the product brand, BETA badge, a model indicator (`llama3.1:8b`), and an "Online" status pill. No props.

### `FileUploader.jsx`
Props: `title`, `subtitle`, `accent`, `files`, `setFiles`, `maxFiles`

Accepts `.pdf`, `.csv`, `.xlsx`, `.docx`, `.txt`. Uses `react-dropzone` for drag-and-drop. Shows file extension badges (color-coded) and file sizes. Prevents duplicates by filename.

### `DeviceSection.jsx`
Props: `device`, `index`

The primary result component. Manages `mandatoryParams` (Set) locally. Computes `criticalFails` per vendor from the set. Renders:
- Expandable header with mini-stats
- VendorScoreCard × vendors
- ComparisonTable
- VendorAnalysisCard × vendors (pros/cons)
- Conclusion box

### `ComparisonTable.jsx`
Props: `data`, `offerFiles`, `mandatoryParams`, `onToggleMandatory`

Renders the parameter table with:
- Filter bar (Show All / Non-Compliant / Gaps Only)
- Sticky parameter column
- Status badges per vendor cell
- Range fit progress bars
- Flag buttons for mandatory marking
- Legend row at bottom

### `VendorRadarChart.jsx`
Props: `devices`, `offerFiles`

Switches between radar (3+ devices) and bar chart (1–2 devices). Includes score breakdown table. Uses 8-color palette.

### `Chatbox.jsx`
Props: `analysisResult`

Self-contained chat widget. POSTs to `/api/chat`. Shows suggested questions before first message. Auto-scrolls. Enter to send.

---

## 9. Backend API Reference

### `POST /api/analyze-multi`

**Request:**
```json
{
  "specs": [
    { "name": "RE001.pdf", "content": "<base64>" },
    { "name": "RE002.pdf", "content": "<base64>" }
  ],
  "offers": [
    { "name": "VendorA_quote.pdf", "content": "<base64>" },
    { "name": "VendorB_quote.pdf", "content": "<base64>" }
  ]
}
```

**Response:**
```json
{
  "status": "success",
  "data": {
    "devices": [
      {
        "device_name": "RE001.pdf",
        "columns": ["Parameter", "Specification", "VendorA_quote.pdf", "VendorB_quote.pdf", "Notes"],
        "rows": [
          {
            "Parameter": "Sensor type",
            "Specification": "Multiwave",
            "VendorA_quote.pdf": "Multi-Wavelength Pyrometer",
            "VendorA_quote.pdf_status": "SATISFIES",
            "VendorB_quote.pdf": "Single wavelength",
            "VendorB_quote.pdf_status": "DOES NOT SATISFY",
            "Notes": "❌ Does not satisfy: VendorB — Spec: Multiwave"
          }
        ],
        "conclusion": "VendorA satisfies 87% of RE001 requirements...",
        "recommended_vendor": "VendorA_quote.pdf",
        "compliance_scores": { "VendorA_quote.pdf": 87.0, "VendorB_quote.pdf": 61.5 },
        "pros": { "VendorA_quote.pdf": ["Sensor type: Multi-Wavelength Pyrometer", ...] },
        "cons": { "VendorB_quote.pdf": ["Sensor type: spec='Multiwave', offered='Single wavelength'", ...] }
      }
    ],
    "overall_conclusion": "Across all devices, VendorA performs best...",
    "offer_files": ["VendorA_quote.pdf", "VendorB_quote.pdf"]
  }
}
```

### `POST /api/chat`

**Request:**
```json
{
  "question": "Which vendor best covers the temperature range?",
  "context": { ... }  // Full /api/analyze-multi response data
}
```

**Response:**
```json
{ "answer": "VendorA covers the full 600–800°C strip temperature range (SATISFIES)..." }
```

### `GET /health`
```json
{ "status": "ok" }
```

---

## 10. Data Flow — End to End

```
1. User selects files in FileUploader
   → Files stored as File objects in React state

2. User clicks "Generate Compliance Report"
   → Each file is read with FileReader as Data URL
   → Base64 content extracted from data URL
   → POST to /api/analyze-multi with JSON body

3. Backend: decode_and_parse()
   → base64.b64decode() each file
   → Write to backend/uploads/
   → parse_document() → plain text
   → Return list of { filename, content }

4. Backend: analyze_multi_device() (per spec file)
   → extract_parameters(spec, is_spec=True)
      → Chunks text into 5000-char pieces
      → Calls spec_extract_prompt via Ollama llama3.1:8b
      → Returns list of { name, value } dicts
   → For each offer:
      → extract_parameters(offer, device_hint="RE001")
      → Calls device_extract_prompt scoped to RE001

5. normalize_parameter_names()
   → Groups similar names using SequenceMatcher
   → Creates canonical name for each group

6. build_comparison_table_multi()
   → Rows come from spec params only
   → Each row: _lookup_value() in spec and each offer
   → Three-phase lookup (exact → token → fuzzy)
   → Returns columns + rows

7. check_all_compliance()
   → Phase 1: rule-based (most cells resolved here)
   → Phase 2: LLM batch for ambiguous cells
   → Writes {vendor}_status to each row

8. generate_compliance_notes()
   → Assembles ✅/❌/⚠️/ℹ️ text from statuses

9. generate_device_conclusion()
   → Calculates weighted compliance scores
   → Computes pros/cons
   → LLM writes narrative conclusion

10. generate_overall_conclusion()
    → Summarizes across all devices

11. JSON response → frontend

12. React renders:
    → DeviceSection per device
    → ComparisonTable inside each section
    → VendorRadarChart (cross-device view)
    → Chatbox (Q&A interface)

13. User can:
    → Filter table (non-compliant / gaps)
    → Mark parameters as mandatory
    → Download PDF report
    → Download Excel template
    → Re-analyse with same files
    → Ask questions in chat
```

---

## 11. LLM Prompting Strategy

All prompts use Llama 3.1's native chat format with explicit role headers:
```
<|begin_of_text|><|start_header_id|>system<|end_header_id|>
... system instructions ...
<|eot_id|><|start_header_id|>user<|end_header_id|>
... user content ...
<|eot_id|><|start_header_id|>assistant<|end_header_id|>
```

This format signals to llama3.1:8b to stay in the correct generation mode and not hallucinate additional turns.

### JSON Output Enforcement
Extraction and compliance prompts use `format="json"` on the Ollama LLM instance. This forces the model into JSON generation mode, significantly reducing prose leakage. The `parse_json_safely()` function handles edge cases:
1. Try `json.loads()` directly
2. Find outermost `{...}` block and try again
3. Strip markdown code fences and retry
4. Return None → retry or fallback

### Temperature Settings
- Extraction (`spec_extract_prompt`, `device_extract_prompt`): `temperature=0` — deterministic, no hallucination
- Compliance (`compliance_batch_prompt`): `temperature=0` — rule-based verdicts
- Conclusions (`device_conclusion_prompt`): `temperature=0` — consistent scoring
- Chat (`_chat_llm`): `temperature=0.15` — slightly creative for natural phrasing

### Context Window Management
`NUM_CTX=16384` tokens allows processing of large spec documents. `CHUNK_CHARS=5000` ensures no single LLM call exceeds the available context. The compliance batch prompt caps at 20 items per call to keep the input manageable.

---

## 12. Known Design Decisions & Trade-offs

| Decision | Rationale | Trade-off |
|---|---|---|
| Local LLM (Ollama) | Data privacy, no API costs | Slower than cloud; requires 8GB+ RAM |
| llama3.1:8b | Best quality/speed ratio for local use | GPT-4 would give better accuracy |
| Spec-driven rows | Correct compliance model (spec = requirements) | If spec extraction misses a parameter, it won't appear in the table |
| Client-side PDF/Excel | No server storage, instant download | Large reports may be slow on weak machines |
| Per-device vendor extraction | Avoids cross-contamination in multi-device offers | Adds N × M LLM calls (slower for many devices × many offers) |
| Chunk size 5000 chars | Fits in context window comfortably | Very long documents need many chunks = more LLM calls |
| NONE not in missing tokens | NONE is a valid spec requirement | Legacy data with "none" as placeholder may appear in table |
| Fuzzy threshold 0.65 | Catches synonym variations | Very similar but different parameters may merge incorrectly |
| Local state for mandatory params | Simple, no backend needed | Resets on page refresh or re-analysis |

---

## 13. Configuration Reference

### Frontend — `tailwind.config.js`

| Key | Value | Usage |
|---|---|---|
| `colors.accent` | `#FF6B00` | Orange buttons, highlights, CTAs |
| `colors.primary` | `#2F2F2F` | Dark text, headers |
| `fontFamily.sans` | `['Inter', 'sans-serif']` | All body text |

### Backend — `llm_engine.py` Constants

| Constant | Default | Effect |
|---|---|---|
| `MODEL` | `llama3.1:8b` | Which Ollama model to use |
| `NUM_CTX` | `16384` | Context window for extraction |
| `NUM_PREDICT` | `8192` | Max tokens per extraction call |
| `FUZZY_THRESHOLD` | `0.65` | Name normalization sensitivity |
| `FUZZY_CELL_MIN` | `0.60` | Value lookup fuzzy floor |
| `EXTRACT_RETRIES` | `3` | Retries on JSON parse failure |
| `COMPLIANCE_BATCH_SIZE` | `20` | Items per LLM compliance call |
| `CHUNK_CHARS` | `5000` | Characters per document chunk |

### FastAPI — `main.py`

| Setting | Value |
|---|---|
| CORS origins | `*` (all, suitable for local dev) |
| Upload directory | `backend/uploads/` |
| Default port | `8000` |

---

*This document covers the complete implementation as of April 2026. For questions, contact the project author.*
