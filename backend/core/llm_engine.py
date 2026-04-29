from langchain_ollama import OllamaLLM
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import JsonOutputParser
from pydantic import BaseModel, Field
from typing import List, Dict, Optional
from difflib import SequenceMatcher
import json
import os
import re


# -----------------------------------------------------------------------
# Pydantic Models
# -----------------------------------------------------------------------

class ExtractedDoc(BaseModel):
    parameters: List[Dict[str, str]] = Field(
        description="List of all parameters, each with 'name' and 'value' keys"
    )


# -----------------------------------------------------------------------
# Central Configuration — edit here, nowhere else
# -----------------------------------------------------------------------

MODEL      = os.environ.get("AUDITOR_MODEL",      "llama3.1:8b")
NUM_CTX    = int(os.environ.get("AUDITOR_NUM_CTX",    16384))
NUM_PREDICT= int(os.environ.get("AUDITOR_NUM_PREDICT", 8192))
NUM_THREAD = int(os.environ.get("AUDITOR_NUM_THREAD",  max(1, (os.cpu_count() or 4) - 1)))
FUZZY_THRESHOLD      = float(os.environ.get("AUDITOR_FUZZY_THRESHOLD", 0.65))
FUZZY_CELL_MIN       = float(os.environ.get("AUDITOR_FUZZY_CELL_MIN",  0.60))
EXTRACT_RETRIES      = int(os.environ.get("AUDITOR_EXTRACT_RETRIES",   3))
COMPLIANCE_BATCH_SIZE = int(os.environ.get("AUDITOR_COMPLIANCE_BATCH", 20))
CHUNK_CHARS          = int(os.environ.get("AUDITOR_CHUNK_CHARS",       5000))

# Compliance status constants
SATISFIES        = "SATISFIES"
DOES_NOT_SATISFY = "DOES NOT SATISFY"
NOT_SPECIFIED    = "NOT SPECIFIED"
INFORMATIONAL    = "INFORMATIONAL"
VALID_STATUSES   = {SATISFIES, DOES_NOT_SATISFY, NOT_SPECIFIED, INFORMATIONAL}

llm = OllamaLLM(
    model=MODEL,
    format="json",
    temperature=0,
    num_ctx=NUM_CTX,
    num_predict=NUM_PREDICT,
    num_thread=NUM_THREAD,
)

extract_parser = JsonOutputParser(pydantic_object=ExtractedDoc)


# -----------------------------------------------------------------------
# Text Sanitiser
# -----------------------------------------------------------------------

_UNICODE_REPLACEMENTS = {
    "\u00b0": " degrees",
    "\u00b5": "u",
    "\u00d7": "x",
    "\u00f8": "0",
    "\u2013": "-",
    "\u2014": "-",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2212": "-",
    "\u00b1": "+/-",
    "\u2264": "<=",
    "\u2265": ">=",
    "\u03a9": "Ohm",
    "\u03bc": "u",
    "\u00ae": "(R)",
    "\u2122": "(TM)",
}

def sanitise_text(text: str) -> str:
    for char, replacement in _UNICODE_REPLACEMENTS.items():
        text = text.replace(char, replacement)
    text = re.sub(r"[^\x09\x0A\x0D\x20-\x7E\x80-\xFF]", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# -----------------------------------------------------------------------
# Missing Value Detection  (shared by all compliance functions)
# -----------------------------------------------------------------------

_MISSING_TOKENS = {"—", "-", "n/a", "na", "null", "not specified", "tbd", ""}
# NOTE: "none" is intentionally NOT in this set.
# In a specification context, "NONE" is a valid requirement (e.g. "Analog Inputs: NONE").
# We only treat the above tokens as truly absent values.

def _is_missing(val: str) -> bool:
    """Returns True if the value is empty, N/A, or a placeholder dash."""
    return str(val).strip().lower() in _MISSING_TOKENS


# -----------------------------------------------------------------------
# Extraction Prompt
# -----------------------------------------------------------------------

_EXTRACT_PARAM_TYPES = """\
- Measurement ranges (temperature, pressure, flow, level, distance, speed, voltage, current, frequency, etc.)
- Physical properties (accuracy, resolution, repeatability, response time, linearity, hysteresis)
- Environmental ratings (ingress protection, operating temperature, humidity, hazardous area classification)
- Electrical specs (supply voltage, power consumption, signal output type, communication protocols)
- Mechanical specs (dimensions, weight, process connection, mounting type, material, enclosure)
- Performance specs (measuring range, span, set point, calibration, drift)
- Certifications and approvals (ATEX, IECEx, SIL, CE, FM, etc.)
- Model numbers and variants (instrument model, version, configuration code)
- Process conditions (medium, fluid type, operating pressure, operating temperature)\
"""

_EXTRACT_SKIP = """\
- File names, document numbers, revision letters, sheet names
- Dates, page numbers, company names, addresses, contact info
- Section headings, table headers, column headers
- Administrative fields like "Prepared by", "Approved by", "Customer", "Project"
- Error messages, diagnostic text, or anything that looks like a system error\
"""

_EXTRACT_RULES = """\
1. Extract EVERY genuine technical parameter you find. Do NOT skip measurements or specs.
2. Each parameter is a separate entry. Do NOT group multiple specs into one entry.
3. If a value is missing or genuinely unclear, write "N/A" as the value.
4. Output ONLY valid JSON. No prose. No markdown. No extra text.
5. "By Vendor" IS a valid specification value — it means the spec defers the exact value to the vendor. ALWAYS extract parameters with "By Vendor" values.
6. "NONE" IS a valid specification value — it means the requirement is explicitly zero or none (e.g. no analog inputs, no accessories). ALWAYS extract these.
7. "YES" and "NO" ARE valid binary specification values. ALWAYS extract them.
8. In a spec datasheet table, extract EVERY row — even rows whose values are YES, NO, NONE, PERPENDICULAR, MULTIWAVE, or other short categorical values.\
"""

_EXTRACT_FORMAT = """\
{{
  "parameters": [
    {{"name": "Parameter Name", "value": "Exact Value"}},
    {{"name": "Another Parameter", "value": "Its Value"}}
  ]
}}\
"""

# Generic extraction (kept for legacy /api/analyze)
extract_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a forensic technical auditor. Extract ONLY engineering and technical parameters.

EXTRACT:
{param_types}

SKIP:
{skip_types}

RULES:
{rules}

REQUIRED FORMAT:
{fmt}

<|eot_id|><|start_header_id|>user<|end_header_id|>
FILE: {{filename}}

CONTENT:
{{document}}

<|eot_id|><|start_header_id|>assistant<|end_header_id|>""".format(
        param_types=_EXTRACT_PARAM_TYPES,
        skip_types=_EXTRACT_SKIP,
        rules=_EXTRACT_RULES,
        fmt=_EXTRACT_FORMAT,
    ),
    input_variables=["document", "filename"],
)

# Spec-document extraction — used when extracting requirements from a spec sheet.
# More aggressive than the generic prompt: treats every row in a "TECHNICAL
# SPECIFICATION" table as a parameter, and explicitly preserves YES/NO/NONE/By Vendor.
spec_extract_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a forensic technical auditor reading a TECHNICAL SPECIFICATION document.
This document defines REQUIREMENTS that vendor equipment must satisfy.
Your job is to extract every requirement from the specification — these will become
the rows of a compliance comparison table.

EXTRACT ALL OF THE FOLLOWING:
{param_types}

CRITICAL — also extract these even though values look simple:
- Any row in a "TECHNICAL SPECIFICATION" or datasheet table, regardless of value
- Parameters whose value is "YES" or "NO" (these are binary requirements)
- Parameters whose value is "NONE" (this means the spec requires zero of this item)
- Parameters whose value is "By Vendor" (this means the vendor must propose the value)
- Parameters whose value is "Perpendicular", "Multiwave", "Flange mount", etc.
- Ranges like "600-800 degrees C", "950-1200 degrees C" — keep the full range text
- All site data, furnace characteristics, and general specification fields

SKIP:
- File names, document numbers, revision letters, sheet names
- Dates, page numbers, company names, addresses, contact info
- Pure section headings with no value (e.g. "GENERAL REQUIREMENTS" alone)
- "Prepared by", "Approved by", "Customer", "Project" admin fields

RULES:
{rules}

REQUIRED FORMAT:
{fmt}

<|eot_id|><|start_header_id|>user<|end_header_id|>
FILE: {{filename}}

CONTENT:
{{document}}

<|eot_id|><|start_header_id|>assistant<|end_header_id|>""".format(
        param_types=_EXTRACT_PARAM_TYPES,
        rules=_EXTRACT_RULES,
        fmt=_EXTRACT_FORMAT,
    ),
    input_variables=["document", "filename"],
)

# Device-scoped extraction (used for vendor offers when the target device is known)
device_extract_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a forensic technical auditor extracting specifications for ONE specific device.

TARGET DEVICE: "{{device_hint}}"

This document may cover MULTIPLE products or devices. Your job:
1. Search for a section, table, or entry that matches "{{device_hint}}" by name, tag, model number, or instrument code.
2. If an exact match is found, extract ONLY that device's technical parameters.
3. If no exact match exists, identify the product/device MOST SIMILAR to "{{device_hint}}" (closest name, code, or description) and extract its parameters.
4. Do NOT mix parameters from different devices. Do NOT include parameters that clearly belong to a different device.
5. Parameters that apply to all devices in the document (e.g. common certifications, shared electrical supply) may be included.

EXTRACT:
{param_types}

SKIP:
{skip_types}

RULES:
{rules}

REQUIRED FORMAT:
{fmt}

<|eot_id|><|start_header_id|>user<|end_header_id|>
FILE: {{filename}}

CONTENT:
{{document}}

<|eot_id|><|start_header_id|>assistant<|end_header_id|>""".format(
        param_types=_EXTRACT_PARAM_TYPES,
        skip_types=_EXTRACT_SKIP,
        rules=_EXTRACT_RULES,
        fmt=_EXTRACT_FORMAT,
    ),
    input_variables=["document", "filename", "device_hint"],
)


# -----------------------------------------------------------------------
# Conclusion Prompt  (legacy single-table flow)
# -----------------------------------------------------------------------

conclusion_prompt = PromptTemplate(
    template="""You are a Senior Technical Auditor.

Comparison summary:
- Specification files: {spec_files}
- Vendor offer files: {offer_files}
- Total parameters compared: {total_params}
- Parameters with at least one mismatch: {mismatch_count}
- Top mismatches: {top_mismatches}

Write a professional audit conclusion (4-6 sentences) covering:
1. Which vendors comply with the specifications
2. Key discrepancies or gaps
3. Overall recommendation

Return ONLY this JSON — no extra text:
{{"conclusion": "Your conclusion text here."}}""",
    input_variables=["spec_files", "offer_files", "total_params", "mismatch_count", "top_mismatches"],
)


# -----------------------------------------------------------------------
# Per-Device Conclusion Prompt  (multi-device flow)
# -----------------------------------------------------------------------

device_conclusion_prompt = PromptTemplate(
    template="""You are a Senior Technical Procurement Auditor evaluating vendor offers for a specific device.

Device Specification: {device_name}
Vendor Offers Evaluated: {offer_files}
Total Parameters Compared: {total_params}

Vendor Compliance Scores (weighted: range parameters use % coverage, binary parameters use 0 or 100):
{compliance_scores}

Range Coverage Details (where the spec defined a numeric range, vendor coverage % is shown):
{range_fit_details}

Key Parameters Where Vendors DO NOT SATISFY the Specification:
{top_mismatches}

Write a professional 3-5 sentence audit conclusion that:
1. Identifies the best-matching vendor and the specific reasons it leads
2. Highlights the most critical non-compliance issues for each vendor, including partial range coverage where relevant
3. Provides a clear procurement recommendation with technical justification

Return ONLY this JSON object — no extra text, no markdown:
{{"conclusion": "Your conclusion text here.", "recommended_vendor": "exact filename of best-matching vendor"}}""",
    input_variables=["device_name", "offer_files", "total_params", "compliance_scores", "top_mismatches", "range_fit_details"],
)


# -----------------------------------------------------------------------
# Overall Conclusion Prompt  (multi-device flow)
# -----------------------------------------------------------------------

overall_conclusion_prompt = PromptTemplate(
    template="""You are a Senior Technical Procurement Manager reviewing vendor evaluations across multiple devices.

Number of devices evaluated: {num_devices}
Number of vendors compared: {num_vendors}

Per-device results:
{device_summaries}

Write a 3-5 sentence overall procurement conclusion that:
1. Identifies which vendor performs best across all devices
2. Notes any consistent strengths or weaknesses per vendor
3. Gives a clear strategic procurement recommendation

Return ONLY this JSON object — no extra text:
{{"overall_conclusion": "Your conclusion text here."}}""",
    input_variables=["num_devices", "num_vendors", "device_summaries"],
)


# -----------------------------------------------------------------------
# Compliance Batch Prompt  (multi-device flow)
# -----------------------------------------------------------------------

compliance_batch_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a technical procurement compliance auditor. For each numbered item, determine if the vendor value SATISFIES the specification requirement.

VERDICT RULES:
- "SATISFIES": Vendor meets or exceeds the specification
  Examples:
    spec "max 1200 degrees C", vendor "250-1600 degrees C" -> SATISFIES (range covers 1200)
    spec "120VAC", vendor "90-260VAC 50-60Hz" -> SATISFIES (range includes 120V)
    spec "50m", vendor "200ft/61m" -> SATISFIES (61m >= 50m)
    spec "YES", vendor "YES" -> SATISFIES
    spec "Multiwave", vendor "Multi-Wavelength Pyrometer" -> SATISFIES (same technology)
    spec "1586mm", vendor "FOV1586mm/50" -> SATISFIES (value present)
    spec "Flange mount", vendor "FM2Q: Flange Mount with 2in SS ANSI RF Flange" -> SATISFIES
- "DOES NOT SATISFY": Vendor clearly cannot meet spec
  Examples:
    spec "1200 degrees C", vendor "260-925 degrees C" -> DOES NOT SATISFY (max 925 < 1200)
    spec "YES", vendor "NO" -> DOES NOT SATISFY
    spec "50m", vendor "30m" -> DOES NOT SATISFY
- "NOT SPECIFIED": Spec value or vendor value is missing ("—", "N/A", blank)
- "INFORMATIONAL": Spec has no requirement ("—") but vendor provides data for this parameter

Output ONLY valid JSON — no prose, no markdown, no extra fields:
{{"results": [{{"id": 0, "status": "SATISFIES"}}, {{"id": 1, "status": "DOES NOT SATISFY"}}, ...]}}
<|eot_id|><|start_header_id|>user<|end_header_id|>
{items_json}
<|eot_id|><|start_header_id|>assistant<|end_header_id|>""",
    input_variables=["items_json"],
)


# -----------------------------------------------------------------------
# Robust JSON Parser
# -----------------------------------------------------------------------

def parse_json_safely(raw) -> Optional[dict]:
    if isinstance(raw, dict):
        return raw
    text = str(raw).strip()
    try:
        return json.loads(text)
    except Exception:
        pass
    start = text.find("{")
    end   = text.rfind("}") + 1
    if start >= 0 and end > start:
        try:
            return json.loads(text[start:end])
        except Exception:
            pass
    cleaned = re.sub(r"```(?:json)?", "", text).strip()
    try:
        return json.loads(cleaned)
    except Exception:
        pass
    return None


# -----------------------------------------------------------------------
# Extraction with Retry
# -----------------------------------------------------------------------

def _split_into_chunks(text: str, max_chars: int = CHUNK_CHARS) -> List[str]:
    """Split text into chunks ≤ max_chars, splitting on line boundaries."""
    lines  = text.split('\n')
    chunks: List[str] = []
    buf:    List[str] = []
    buf_len = 0

    for line in lines:
        line_len = len(line) + 1  # +1 for the newline
        if buf_len + line_len > max_chars and buf:
            chunks.append('\n'.join(buf))
            buf     = [line]
            buf_len = line_len
        else:
            buf.append(line)
            buf_len += line_len

    if buf:
        chunks.append('\n'.join(buf))

    return chunks or [text]


def _extract_from_chunk(
    chunk: str,
    filename: str,
    retries: int = EXTRACT_RETRIES,
    device_hint: Optional[str] = None,
    is_spec: bool = False,
) -> List[Dict[str, str]]:
    """Extract parameters from a single text chunk with retry.

    is_spec=True  → uses spec_extract_prompt (aggressive, preserves YES/NO/NONE/By Vendor)
    device_hint   → uses device_extract_prompt (scoped to one device in a multi-device offer)
    default       → uses generic extract_prompt
    """
    if device_hint:
        chain       = device_extract_prompt | llm
        invoke_args = {"document": chunk, "filename": filename, "device_hint": device_hint}
    elif is_spec:
        chain       = spec_extract_prompt | llm
        invoke_args = {"document": chunk, "filename": filename}
    else:
        chain       = extract_prompt | llm
        invoke_args = {"document": chunk, "filename": filename}

    for attempt in range(1, retries + 1):
        try:
            raw    = chain.invoke(invoke_args)
            parsed = parse_json_safely(raw)
            if parsed is None:
                raise ValueError("Could not parse JSON")
            params = parsed.get("parameters", [])
            valid  = [
                p for p in params
                if isinstance(p, dict) and "name" in p and "value" in p
                and str(p["name"]).strip()
            ]
            if not valid:
                raise ValueError(f"0 valid parameters (raw count: {len(params)})")
            return valid
        except Exception as e:
            print(f"  ⚠️  Attempt {attempt}/{retries} failed ({filename}): {e}")
    return []


def extract_parameters(
    doc: dict,
    retries: int = EXTRACT_RETRIES,
    device_hint: Optional[str] = None,
    is_spec: bool = False,
) -> List[Dict[str, str]]:
    """
    Extract all technical parameters from a document.

    Large documents are split into CHUNK_CHARS-sized pieces so the LLM
    never sees a truncated context window. Parameters from all chunks are
    merged; duplicates (same name, case-insensitive) are dropped.

    is_spec=True   : use the spec-optimised prompt (preserves YES/NO/NONE/By Vendor).
    device_hint    : when set (e.g. "RE001"), the device-scoped prompt is used
                     so the LLM extracts only the parameters for that specific device.
    """
    cleaned = sanitise_text(doc["content"])
    mode_tag = f" [targeting '{device_hint}']" if device_hint else (" [SPEC mode]" if is_spec else "")
    print(f"\n  📝 '{doc['filename']}'{mode_tag} — {len(cleaned)} chars total")

    chunks = _split_into_chunks(cleaned)
    if len(chunks) > 1:
        print(f"  📦 Split into {len(chunks)} chunks ({CHUNK_CHARS} chars each)")

    all_params: List[Dict[str, str]] = []
    seen_lower: set = set()

    for i, chunk in enumerate(chunks, 1):
        label = (
            f"{doc['filename']} [part {i}/{len(chunks)}]"
            if len(chunks) > 1
            else doc["filename"]
        )
        print(f"  🔍 Extracting chunk {i}/{len(chunks)} ({len(chunk)} chars)…")
        params = _extract_from_chunk(chunk, label, retries,
                                     device_hint=device_hint, is_spec=is_spec)

        added = 0
        for p in params:
            name_key = p["name"].strip().lower()
            if name_key not in seen_lower:
                all_params.append(p)
                seen_lower.add(name_key)
                added += 1

        print(f"  ✅ Chunk {i}: {len(params)} extracted, {added} new (total: {len(all_params)})")

    if not all_params:
        print(f"  ❌ All extraction attempts failed for '{doc['filename']}'.")

    return all_params


# -----------------------------------------------------------------------
# Fuzzy Parameter Normalization
# -----------------------------------------------------------------------

def string_similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower().strip(), b.lower().strip()).ratio()


def normalize_parameter_names(
    all_names: List[str],
    threshold: float = FUZZY_THRESHOLD,
) -> Dict[str, str]:
    groups: List[List[str]] = []
    for name in all_names:
        matched_group = None
        best_score    = 0.0
        for group in groups:
            score = max(string_similarity(name, member) for member in group)
            if score >= threshold and score > best_score:
                best_score    = score
                matched_group = group
        if matched_group is not None:
            matched_group.append(name)
        else:
            groups.append([name])

    mapping: Dict[str, str] = {}
    for group in groups:
        canonical = max(group, key=lambda x: len(x))
        for name in group:
            mapping[name] = canonical
    return mapping


# -----------------------------------------------------------------------
# Notes Generator  (legacy single-table flow — kept for /api/analyze)
# -----------------------------------------------------------------------

def _extract_number(text: str) -> Optional[float]:
    m = re.search(r"[-+]?\d+(?:[.,]\d+)?", text.replace(",", "."))
    return float(m.group().replace(",", ".")) if m else None


def generate_notes(
    row: Dict[str, str],
    spec_files: List[str],
    offer_files: List[str],
) -> str:
    spec_vals  = {f: row.get(f, "—") for f in spec_files}
    offer_vals = {f: row.get(f, "—") for f in offer_files}

    present_specs  = {f: v for f, v in spec_vals.items()  if v != "—"}
    present_offers = {f: v for f, v in offer_vals.items() if v != "—"}
    missing_offers = [f for f in offer_files if row.get(f, "—") == "—"]
    missing_specs  = [f for f in spec_files  if row.get(f, "—") == "—"]

    if not offer_files or not spec_files:
        all_files = spec_files + offer_files
        all_vals  = {f: row.get(f, "—") for f in all_files}
        present   = {f: v for f, v in all_vals.items() if v != "—"}
        missing   = [f for f, v in all_vals.items()    if v == "—"]
        if not present:
            return "⚠️ Not present in any file"
        unique_vals = list(dict.fromkeys(v.lower().strip() for v in present.values()))
        if missing:
            missing_str = ", ".join(missing)
            if len(unique_vals) == 1:
                return f"⚠️ Missing in: {missing_str}"
            diffs = " | ".join(f"{f}: {v}" for f, v in present.items())
            return f"❌ Values differ — {diffs} | Missing: {missing_str}"
        if len(unique_vals) == 1:
            return "✅ Identical across all files"
        diffs = " | ".join(f"{f}: {v}" for f, v in present.items())
        return f"❌ Values differ — {diffs}"

    if not present_specs and not present_offers:
        return "⚠️ Not documented in any file"
    if not present_specs:
        offered_by = ", ".join(present_offers.keys())
        return f"ℹ️ Not in spec — offered by: {offered_by}"

    ref_val = next(iter(present_specs.values()))
    ref_num = _extract_number(ref_val)
    notes: List[str] = []

    if not present_offers:
        all_missing = ", ".join(missing_offers)
        return f"⚠️ Spec: {ref_val} | Not provided by: {all_missing}"
    if missing_offers:
        notes.append(f"⚠️ Missing in: {', '.join(missing_offers)}")
    if missing_specs:
        notes.append(f"ℹ️ Spec gap in: {', '.join(missing_specs)}")

    mismatches: List[str] = []
    numeric_diffs: List[float] = []

    for fname, oval in present_offers.items():
        if oval.lower().strip() == ref_val.lower().strip():
            continue
        mismatches.append(f"{fname}: '{oval}'")
        if ref_num is not None:
            onum = _extract_number(oval)
            if onum is not None:
                numeric_diffs.append(onum - ref_num)

    if mismatches:
        direction = ""
        if numeric_diffs and len(numeric_diffs) == len(present_offers):
            if all(d > 0 for d in numeric_diffs):
                direction = " (all offers exceed spec)"
            elif all(d < 0 for d in numeric_diffs):
                direction = " (all offers below spec)"
        notes.append(
            f"❌ Mismatch — spec: '{ref_val}' | "
            + " | ".join(mismatches)
            + direction
        )
    elif not notes:
        return "✅ All offers compliant"

    return " | ".join(notes)


# -----------------------------------------------------------------------
# Table Builder  (legacy single-table flow — kept for /api/analyze)
# -----------------------------------------------------------------------

def build_comparison_table(
    extracted_data: Dict[str, List[Dict[str, str]]],
    name_mapping: Dict[str, str],
    all_docs: List[dict],
    spec_files: List[str],
    offer_files: List[str],
) -> tuple:
    file_names = [d["filename"] for d in all_docs]

    canonical_seen:   set        = set()
    canonical_params: List[str] = []

    for doc in all_docs:
        for p in extracted_data.get(doc["filename"], []):
            original  = p["name"].strip()
            canonical = name_mapping.get(original, original)
            key       = canonical.lower()
            if key not in canonical_seen:
                canonical_params.append(canonical)
                canonical_seen.add(key)

    columns = ["Parameter"] + file_names + ["Notes"]
    rows: List[Dict[str, str]] = []

    for canonical in canonical_params:
        row: Dict[str, str] = {"Parameter": canonical}

        for filename in file_names:
            params = extracted_data.get(filename, [])
            value  = "—"

            for p in params:
                mapped = name_mapping.get(p["name"].strip(), p["name"].strip())
                if mapped.lower() == canonical.lower():
                    v = str(p["value"]).strip()
                    value = v if v and v.lower() not in ("", "none", "null", "n/a") else "—"
                    break

            if value == "—":
                best_score = FUZZY_CELL_MIN
                for p in params:
                    score = string_similarity(p["name"], canonical)
                    if score > best_score:
                        best_score = score
                        v = str(p["value"]).strip()
                        value = v if v and v.lower() not in ("", "none", "null", "n/a") else "—"

            row[filename] = value

        row["Notes"] = generate_notes(row, spec_files, offer_files)
        rows.append(row)

    return columns, rows


# =======================================================================
# COMPLIANCE ENGINE  (multi-device flow only)
# =======================================================================

# Regex helpers
_RANGE_RE  = re.compile(
    r'([+-]?\d+(?:[.,]\d+)?)\s*(?:to|-|~)\s*([+-]?\d+(?:[.,]\d+)?)',
    re.IGNORECASE,
)
_NUMBER_RE = re.compile(r'[+-]?\d+(?:[.,]\d+)?')


def _parse_numbers(text: str) -> List[float]:
    """Extract all numeric values from text."""
    return [float(m.replace(",", ".")) for m in _NUMBER_RE.findall(text)]


def _parse_range(text: str) -> Optional[tuple]:
    """
    Try to extract a (lo, hi) numeric range from text.
    Handles: "250-1600°C", "90 to 260 VAC", "-40 to +85", "0~100"
    """
    m = _RANGE_RE.search(text)
    if m:
        lo = float(m.group(1).replace(",", "."))
        hi = float(m.group(2).replace(",", "."))
        return (min(lo, hi), max(lo, hi))
    return None


def _ft_to_m(val: float) -> float:
    return val * 0.3048


def _calc_range_fit_pct(spec_val: str, vendor_val: str) -> Optional[float]:
    """
    Returns 0-100 % of the spec range that the vendor covers.
    Only computed when the spec itself defines a numeric range.

    • Spec range + vendor range  → overlap / spec_span × 100 (capped at 100)
    • Spec range + vendor point  → 100.0 if inside spec range, else 0.0
    • Spec is not a range        → None (not applicable)
    """
    s_range = _parse_range(spec_val)
    if s_range is None:
        return None
    slo, shi = s_range
    spec_span = shi - slo
    if spec_span <= 0:
        return None

    v_range = _parse_range(vendor_val)
    if v_range is not None:
        vlo, vhi = v_range
        overlap = max(0.0, min(shi, vhi) - max(slo, vlo))
        return round(min(overlap / spec_span * 100.0, 100.0), 1)

    v_nums = _parse_numbers(vendor_val)
    if v_nums:
        return 100.0 if slo <= v_nums[0] <= shi else 0.0

    return None


def _rule_check_compliance(spec_val: str, vendor_val: str) -> Optional[str]:
    """
    Fast rule-based compliance check.
    Returns a status constant or None (delegate to LLM) if ambiguous.
    """
    s = str(spec_val).strip()
    v = str(vendor_val).strip()

    s_miss = _is_missing(s)
    v_miss = _is_missing(v)

    if s_miss and v_miss:
        return NOT_SPECIFIED
    if s_miss:
        return INFORMATIONAL       # vendor offers something not required by spec
    if v_miss:
        return NOT_SPECIFIED       # vendor didn't provide this parameter

    # Exact string match (case-insensitive, normalised whitespace)
    s_norm = re.sub(r'\s+', ' ', s.lower())
    v_norm = re.sub(r'\s+', ' ', v.lower())

    # "By Vendor" spec value — the spec defers the choice to the vendor.
    # Any concrete vendor value satisfies this; absence does not.
    if "by vendor" in s_norm or s_norm.strip() == "vendor":
        return SATISFIES
    if s_norm == v_norm:
        return SATISFIES

    # Spec value appears verbatim inside vendor string
    # (e.g. "YES" in "YES, water cooled"; "1586" in "FOV1586mm/50")
    if s_norm in v_norm:
        return SATISFIES

    # --- Numeric comparison ---
    v_range = _parse_range(v)
    s_nums  = _parse_numbers(s)

    if v_range and s_nums:
        sv  = s_nums[0]
        vlo, vhi = v_range
        if vlo <= sv <= vhi:
            return SATISFIES
        # Try foot→metre conversion (spec in metres, vendor range in ft-equivalent)
        if vlo <= _ft_to_m(sv) <= vhi:
            return SATISFIES
        # Conclude DOES_NOT_SATISFY only when the range is clearly numeric
        # (span >= 2 units and spec string is purely a number+unit)
        if (vhi - vlo) >= 2:
            return DOES_NOT_SATISFY

    # Slash-notation dual value: "200ft/61m" — try each segment
    if '/' in v:
        for part in v.split('/'):
            part_nums = _parse_numbers(part)
            if part_nums and s_nums:
                pv, sv = part_nums[0], s_nums[0]
                if abs(pv - sv) / max(abs(sv), 1e-9) <= 0.02:
                    return SATISFIES
                if abs(_ft_to_m(pv) - sv) / max(abs(sv), 1e-9) <= 0.02:
                    return SATISFIES

    # Both single numeric values: within 1% tolerance
    s_range = _parse_range(s)
    v_nums  = _parse_numbers(v)
    if not s_range and s_nums and v_nums and len(s_nums) == 1 and len(v_nums) == 1:
        sv, vv = s_nums[0], v_nums[0]
        if abs(sv) > 1e-9:
            if abs(vv - sv) / abs(sv) <= 0.01:
                return SATISFIES
            if abs(_ft_to_m(vv) - sv) / abs(sv) <= 0.01:
                return SATISFIES

    return None  # LLM needed


# -----------------------------------------------------------------------
# LLM Batch Compliance Checker  (fallback for ambiguous cases)
# -----------------------------------------------------------------------

def _batch_llm_check_compliance(items: List[Dict]) -> Dict[int, str]:
    """
    LLM compliance check for a list of items.
    Each item: {"id": int, "parameter": str, "spec": str, "vendor": str}
    Returns {item_id: status_string}.
    """
    try:
        chain = compliance_batch_prompt | llm
        raw   = chain.invoke({"items_json": json.dumps(items, ensure_ascii=False)})
        parsed = parse_json_safely(raw)
        if parsed and "results" in parsed:
            result: Dict[int, str] = {}
            for r in parsed["results"]:
                item_id = r.get("id")
                raw_status = str(r.get("status", "")).strip().upper()
                # Normalise common LLM response variants
                if "DOES NOT" in raw_status or "NOT SATISFY" in raw_status or "FAIL" in raw_status:
                    status = DOES_NOT_SATISFY
                elif "SATISF" in raw_status or "PASS" in raw_status or "COMPLI" in raw_status:
                    status = SATISFIES
                elif "INFORM" in raw_status or "ADDITIONAL" in raw_status:
                    status = INFORMATIONAL
                else:
                    status = NOT_SPECIFIED
                if isinstance(item_id, int):
                    result[item_id] = status
            return result
    except Exception as e:
        print(f"  ⚠️  Compliance batch LLM call failed: {e}")
    return {}


# -----------------------------------------------------------------------
# Compliance Orchestrator
# -----------------------------------------------------------------------

def check_all_compliance(
    rows: List[Dict[str, str]],
    offer_files: List[str],
) -> None:
    """
    Adds {vendor}_status fields to every row for every vendor.
    Phase 1: rule-based (fast, no LLM).
    Phase 2: LLM batch for remaining ambiguous cells.
    Mutates rows in-place.
    """
    llm_queue: List[Dict]       = []
    cell_map:  Dict[int, tuple] = {}   # item_id -> (row_idx, vendor)
    item_id = 0

    for row_idx, row in enumerate(rows):
        spec_val = row.get("Specification", "—")
        for vendor in offer_files:
            vendor_val  = row.get(vendor, "—")
            rule_result = _rule_check_compliance(spec_val, vendor_val)
            if rule_result is not None:
                row[f"{vendor}_status"] = rule_result
            else:
                llm_queue.append({
                    "id":        item_id,
                    "parameter": row.get("Parameter", ""),
                    "spec":      spec_val,
                    "vendor":    vendor_val,
                })
                cell_map[item_id] = (row_idx, vendor)
                item_id += 1
            # Store range fit % whenever the spec defines a numeric range
            fit = _calc_range_fit_pct(spec_val, vendor_val)
            if fit is not None:
                row[f"{vendor}_range_fit"] = fit

    total    = len(rows) * len(offer_files)
    by_rules = total - len(llm_queue)
    print(f"  ✅ Compliance: {by_rules}/{total} resolved by rules, {len(llm_queue)} need LLM")

    if not llm_queue:
        return

    # Process in batches
    for batch_start in range(0, len(llm_queue), COMPLIANCE_BATCH_SIZE):
        batch = llm_queue[batch_start : batch_start + COMPLIANCE_BATCH_SIZE]
        batch_num = batch_start // COMPLIANCE_BATCH_SIZE + 1
        print(f"  🤖 LLM compliance batch {batch_num}: {len(batch)} items")
        llm_results = _batch_llm_check_compliance(batch)

        for item in batch:
            iid = item["id"]
            row_idx, vendor = cell_map[iid]
            status = llm_results.get(iid)
            if status is None:
                # Conservative fallback
                sv = rows[row_idx].get("Specification", "—")
                vv = rows[row_idx].get(vendor, "—")
                if _is_missing(sv):
                    status = INFORMATIONAL if not _is_missing(vv) else NOT_SPECIFIED
                elif _is_missing(vv):
                    status = NOT_SPECIFIED
                else:
                    status = DOES_NOT_SATISFY
            rows[row_idx][f"{vendor}_status"] = status


# -----------------------------------------------------------------------
# Compliance Notes Generator
# -----------------------------------------------------------------------

def generate_compliance_notes(
    row: Dict[str, str],
    offer_files: List[str],
) -> str:
    """
    Builds a human-readable Notes string from pre-computed {vendor}_status fields.
    No LLM call — pure string assembly.
    """
    spec_val = row.get("Specification", "—")

    if not offer_files:
        return ""

    if _is_missing(spec_val):
        offered = [v for v in offer_files if not _is_missing(row.get(v, "—"))]
        if offered:
            names = [os.path.splitext(v)[0][:20] for v in offered]
            return f"ℹ️ No spec requirement — offered by: {', '.join(names)}"
        return "⚠️ Not documented in spec or any vendor offer"

    statuses = {v: row.get(f"{v}_status", NOT_SPECIFIED) for v in offer_files}

    satisfying = [v for v, s in statuses.items() if s == SATISFIES]
    failing    = [v for v, s in statuses.items() if s == DOES_NOT_SATISFY]
    not_spec   = [v for v, s in statuses.items() if s == NOT_SPECIFIED]

    def short(name: str) -> str:
        return os.path.splitext(name)[0][:20]

    def short_list(names):
        return [short(n) for n in names]

    def fit_tag(vendor: str) -> str:
        fit = row.get(f"{vendor}_range_fit")
        return f" ({fit}% range)" if fit is not None else ""

    if not satisfying and not failing:
        return f"⚠️ Spec: {spec_val} | Not provided by any vendor"

    if satisfying and not failing:
        sat_str = ", ".join(short(v) + fit_tag(v) for v in satisfying)
        suffix  = (f" | ⚠️ Not provided: {', '.join(short_list(not_spec))}" if not_spec else "")
        return f"✅ All vendors satisfy — Spec: {spec_val} | {sat_str}" + suffix

    if not satisfying and failing:
        fail_str = ", ".join(short(v) + fit_tag(v) for v in failing)
        suffix   = (f" | ⚠️ Not provided: {', '.join(short_list(not_spec))}" if not_spec else "")
        return f"❌ Does not satisfy: {fail_str} — Spec: {spec_val}" + suffix

    # Mixed
    parts = [f"Spec: {spec_val}"]
    if satisfying:
        parts.append("✅ " + ", ".join(short(v) + fit_tag(v) for v in satisfying))
    if failing:
        parts.append("❌ " + ", ".join(short(v) + fit_tag(v) for v in failing))
    if not_spec:
        parts.append(f"⚠️ Not provided: {', '.join(short_list(not_spec))}")
    return " | ".join(parts)


# -----------------------------------------------------------------------
# Comparison Table Builder — Multi-Device Flow
# -----------------------------------------------------------------------

def build_comparison_table_multi(
    extracted_data:      Dict[str, List[Dict[str, str]]],
    name_mapping:        Dict[str, str],
    spec_doc:            dict,
    all_docs_for_device: List[dict],
    offer_files:         List[str],
) -> tuple:
    """
    Builds a spec-driven comparison table for one device.

    Columns: ["Parameter", "Specification"] + offer_files + ["Notes"]

    Row order and membership come exclusively from the specification document.
    Vendor offer documents are only used to look up values for each spec
    parameter — they never add new rows. This ensures the table reflects
    what the specification requires, not what vendors happen to offer.

    {vendor}_status fields are added by check_all_compliance() after this
    function returns.
    """
    spec_filename = spec_doc["filename"]
    spec_params   = extracted_data.get(spec_filename, [])
    print(f"  📋 Spec '{spec_filename}': {len(spec_params)} extracted parameters → {len(spec_params)} table rows")

    # ── Canonical parameter list built from SPEC ONLY ─────────────────────
    # Vendor offer parameters are never added as rows; they are only used as
    # lookup sources when filling in vendor columns.
    canonical_seen:   set        = set()
    canonical_params: List[str] = []

    for p in spec_params:
        original  = p["name"].strip()
        canonical = name_mapping.get(original, original)
        key       = canonical.lower()
        if key not in canonical_seen:
            canonical_params.append(canonical)
            canonical_seen.add(key)

    columns = ["Parameter", "Specification"] + offer_files + ["Notes"]
    rows: List[Dict[str, str]] = []

    def _lookup_value(params: List[Dict[str, str]], canonical: str) -> str:
        """
        Look up the value for `canonical` in `params`.

        Phase 1 — exact match via name_mapping canonical.
        Phase 2 — fuzzy on original parameter name vs canonical.
        Phase 3 — fuzzy on mapped canonical vs canonical (catches
                   cases where the canonical was renamed to a longer
                   vendor term but the spec still maps to the same group).

        Uses _is_missing() throughout for consistent missing-value handling.
        """
        # Phase 1: canonical key equality
        for p in params:
            mapped = name_mapping.get(p["name"].strip(), p["name"].strip())
            if mapped.lower() == canonical.lower():
                v = str(p["value"]).strip()
                return v if not _is_missing(v) else "—"

        # Phase 1.5: word-token containment
        # Catches pairs like "Temperature" ↔ "Operating Temperature" that fall
        # below the fuzzy threshold but share all significant tokens.
        c_sig = {w for w in re.split(r'\W+', canonical.lower()) if len(w) >= 4}
        if c_sig:
            token_candidates = []
            for p in params:
                n_sig = {w for w in re.split(r'\W+', p["name"].strip().lower()) if len(w) >= 4}
                if n_sig and (n_sig.issubset(c_sig) or c_sig.issubset(n_sig)):
                    v = str(p["value"]).strip()
                    if not _is_missing(v):
                        token_candidates.append((string_similarity(p["name"], canonical), v))
            if token_candidates:
                return max(token_candidates)[1]

        # Phase 2 & 3: fuzzy fallback
        best_score = FUZZY_CELL_MIN
        best_val   = "—"
        for p in params:
            orig   = p["name"].strip()
            mapped = name_mapping.get(orig, orig)
            score  = max(
                string_similarity(orig,   canonical),
                string_similarity(mapped, canonical),
            )
            if score > best_score:
                v = str(p["value"]).strip()
                if not _is_missing(v):
                    best_score = score
                    best_val   = v
        return best_val

    for canonical in canonical_params:
        row: Dict[str, str] = {"Parameter": canonical}
        row["Specification"] = _lookup_value(spec_params, canonical)
        for filename in offer_files:
            row[filename] = _lookup_value(
                extracted_data.get(filename, []), canonical
            )
        row["Notes"] = ""   # filled after check_all_compliance()
        rows.append(row)

    return columns, rows


# =======================================================================
# MULTI-DEVICE FLOW  (used by /api/analyze-multi)
# =======================================================================

def _compute_vendor_pros_cons(
    rows: List[Dict[str, str]],
    spec_file: str,
    offer_files: List[str],
) -> tuple:
    """
    Compute per-vendor pros (SATISFIES) and cons (DOES_NOT_SATISFY / NOT_SPECIFIED)
    using the {vendor}_status fields written by check_all_compliance().
    """
    pros: Dict[str, List[str]] = {v: [] for v in offer_files}
    cons: Dict[str, List[str]] = {v: [] for v in offer_files}

    for row in rows:
        # Support both the new "Specification" column and old spec-filename column
        spec_val = row.get("Specification") or row.get(spec_file, "—")
        if _is_missing(spec_val):
            continue
        param = row.get("Parameter", "")

        for vendor in offer_files:
            vendor_val = row.get(vendor, "—")
            status     = row.get(f"{vendor}_status", NOT_SPECIFIED)

            if status == SATISFIES:
                pros[vendor].append(f"{param}: {vendor_val}")
            elif status == DOES_NOT_SATISFY:
                cons[vendor].append(
                    f"{param}: spec='{spec_val}', offered='{vendor_val}'"
                )
            elif status == NOT_SPECIFIED:
                cons[vendor].append(f"{param}: not provided by vendor")

    return (
        {v: items[:6] for v, items in pros.items()},
        {v: items[:6] for v, items in cons.items()},
    )


def generate_device_conclusion(
    device_name: str,
    rows: List[Dict[str, str]],
    spec_file: str,
    offer_files: List[str],
) -> dict:
    """
    Compute satisfaction scores and generate a per-device conclusion.
    Scores are based on SATISFIES status; narrative is written by the LLM.
    """
    # ── Satisfaction scores ──────────────────────────────────────────────
    # For binary parameters: SATISFIES = 100 pts, DOES_NOT_SATISFY = 0 pts.
    # For range parameters: use the actual range_fit % (0-100) for partial credit.
    compliance_scores:  Dict[str, float]      = {}
    range_fit_summary:  Dict[str, List[str]]  = {v: [] for v in offer_files}

    for vendor in offer_files:
        score_sum = 0.0
        count     = 0
        for row in rows:
            status = row.get(f"{vendor}_status")
            if status not in (SATISFIES, DOES_NOT_SATISFY):
                continue
            fit_pct = row.get(f"{vendor}_range_fit")
            if fit_pct is not None:
                score_sum += fit_pct
                count     += 1
                param    = row.get("Parameter", "")
                spec_val = row.get("Specification", "—")
                range_fit_summary[vendor].append(
                    f"{param} (spec: {spec_val}): {fit_pct}% range coverage"
                )
            else:
                score_sum += 100.0 if status == SATISFIES else 0.0
                count     += 1
        compliance_scores[vendor] = round(
            score_sum / count if count > 0 else 0.0, 1
        )

    # ── Pros / Cons ───────────────────────────────────────────────────────
    pros, cons = _compute_vendor_pros_cons(rows, spec_file, offer_files)

    # ── Non-compliant parameter list for LLM context ─────────────────────
    mismatches: List[str] = []
    for row in rows:
        spec_val = row.get("Specification") or row.get(spec_file, "—")
        if _is_missing(spec_val):
            continue
        for vendor in offer_files:
            if row.get(f"{vendor}_status") == DOES_NOT_SATISFY:
                ov = row.get(vendor, "—")
                mismatches.append(
                    f"{row.get('Parameter', '')}: spec='{spec_val}', "
                    f"{vendor}='{ov}'"
                )

    best_vendor = (
        max(compliance_scores, key=compliance_scores.get)
        if compliance_scores else ""
    )

    # ── LLM narrative ─────────────────────────────────────────────────────
    try:
        chain      = device_conclusion_prompt | llm
        scores_str = "\n".join(
            f"  {v}: {s}% weighted compliance score"
            for v, s in compliance_scores.items()
        )
        range_lines: List[str] = []
        for vendor, items in range_fit_summary.items():
            if items:
                range_lines.append(f"  {vendor}:")
                range_lines.extend(f"    - {it}" for it in items[:8])
        range_fit_str = "\n".join(range_lines) if range_lines else "None"

        raw = chain.invoke({
            "device_name":       device_name,
            "offer_files":       ", ".join(offer_files),
            "total_params":      len(rows),
            "compliance_scores": scores_str,
            "range_fit_details": range_fit_str,
            "top_mismatches":    json.dumps(mismatches[:20], ensure_ascii=False),
        })
        parsed = parse_json_safely(raw)
        if parsed and parsed.get("conclusion"):
            return {
                "conclusion":         parsed["conclusion"],
                "recommended_vendor": parsed.get("recommended_vendor", best_vendor),
                "compliance_scores":  compliance_scores,
                "pros":               pros,
                "cons":               cons,
            }
    except Exception as e:
        print(f"⚠️  Device conclusion LLM failed for '{device_name}': {e}")

    # ── Python fallback ───────────────────────────────────────────────────
    sorted_vendors = sorted(compliance_scores.items(), key=lambda x: x[1], reverse=True)
    conclusion = (
        f"Analysis of {device_name} complete. "
        f"{len(rows)} parameters evaluated across {len(offer_files)} vendor(s). "
    )
    if sorted_vendors:
        best_name, best_score = sorted_vendors[0]
        conclusion += (
            f"{best_name} satisfies {best_score}% of the specified parameters "
            f"and is recommended. "
        )
        if len(sorted_vendors) > 1:
            others = ", ".join(f"{n} ({s}%)" for n, s in sorted_vendors[1:])
            conclusion += f"Other vendors scored: {others}."

    return {
        "conclusion":         conclusion,
        "recommended_vendor": best_vendor,
        "compliance_scores":  compliance_scores,
        "pros":               pros,
        "cons":               cons,
    }


def generate_overall_conclusion(devices: List[dict], offer_files: List[str]) -> str:
    """Generate a single overall conclusion across all devices."""
    if not devices:
        return "No devices were analyzed."

    device_summaries: List[str] = []
    vendor_win_count: Dict[str, int] = {}

    for d in devices:
        scores = d.get("compliance_scores", {})
        best   = max(scores, key=scores.get) if scores else "N/A"
        best_s = scores.get(best, 0)
        vendor_win_count[best] = vendor_win_count.get(best, 0) + 1
        snippet = d["conclusion"][:120].rstrip() + "…"
        device_summaries.append(
            f"- {d['device_name']}: best vendor = {best} ({best_s}% satisfaction). {snippet}"
        )

    try:
        chain = overall_conclusion_prompt | llm
        raw   = chain.invoke({
            "num_devices":      len(devices),
            "num_vendors":      len(offer_files),
            "device_summaries": "\n".join(device_summaries),
        })
        parsed = parse_json_safely(raw)
        if parsed and parsed.get("overall_conclusion"):
            return parsed["overall_conclusion"]
    except Exception as e:
        print(f"⚠️  Overall conclusion LLM failed: {e}")

    top_vendor = (
        max(vendor_win_count, key=vendor_win_count.get)
        if vendor_win_count else "N/A"
    )
    wins = vendor_win_count.get(top_vendor, 0)
    return (
        f"Analysis complete across {len(devices)} device(s) and {len(offer_files)} vendor(s). "
        f"{top_vendor} performed best in {wins} out of {len(devices)} device evaluation(s). "
        f"Review per-device conclusions above for detailed breakdowns and procurement guidance."
    )


# -----------------------------------------------------------------------
# Legacy Conclusion Generator  (used by the single-table /api/analyze)
# -----------------------------------------------------------------------

def generate_conclusion(
    rows: List[Dict[str, str]],
    specs: List[dict],
    offers: List[dict],
) -> str:
    spec_files  = [d["filename"] for d in specs]
    offer_files = [d["filename"] for d in offers]

    mismatches = []
    for row in rows:
        spec_vals = [row.get(f, "—") for f in spec_files]
        spec_val  = next((v for v in spec_vals if v != "—"), None)
        if not spec_val:
            continue
        for of in offer_files:
            ov = row.get(of, "—")
            if ov != "—" and ov.lower() != spec_val.lower():
                mismatches.append(f"{row['Parameter']}: spec={spec_val}, {of}={ov}")

    try:
        chain = conclusion_prompt | llm
        raw   = chain.invoke({
            "spec_files":     ", ".join(spec_files)  or "none",
            "offer_files":    ", ".join(offer_files) or "none",
            "total_params":   len(rows),
            "mismatch_count": len(mismatches),
            "top_mismatches": json.dumps(mismatches[:15], ensure_ascii=False),
        })
        parsed = parse_json_safely(raw)
        if parsed and parsed.get("conclusion"):
            return parsed["conclusion"]
    except Exception as e:
        print(f"⚠️  Conclusion generation failed: {e}")

    return (
        f"Analysis complete. {len(rows)} parameters were compared across "
        f"{len(spec_files) + len(offer_files)} documents. "
        f"{len(mismatches)} parameter mismatches were detected."
    )


# -----------------------------------------------------------------------
# Legacy Entry Point  (single-table flow — kept for /api/analyze)
# -----------------------------------------------------------------------

def analyze_specifications(specs: List[dict], offers: List[dict]) -> dict:
    all_docs = specs + offers
    extracted_data: Dict[str, List[Dict[str, str]]] = {}

    print("\n" + "=" * 60)
    print("STAGE 1: Extracting parameters from each document")
    print("=" * 60)

    for doc in all_docs:
        print(f"\n📄 Processing: {doc['filename']}")
        extracted_data[doc["filename"]] = extract_parameters(doc)

    total_raw = sum(len(v) for v in extracted_data.values())
    print(f"\n✅ Stage 1 complete. Total raw parameters: {total_raw}")

    print("\n" + "=" * 60)
    print("STAGE 2: Normalizing parameter names")
    print("=" * 60)

    all_names_ordered: List[str] = []
    seen_lower: set = set()
    for doc in all_docs:
        for p in extracted_data.get(doc["filename"], []):
            n = p["name"].strip()
            if n.lower() not in seen_lower:
                all_names_ordered.append(n)
                seen_lower.add(n.lower())

    name_mapping     = normalize_parameter_names(all_names_ordered)
    unique_canonical = len({v for v in name_mapping.values()})
    print(f"✅ {len(all_names_ordered)} raw names → {unique_canonical} canonical parameters")

    print("\n" + "=" * 60)
    print("STAGE 3: Building comparison table")
    print("=" * 60)

    spec_files  = [d["filename"] for d in specs]
    offer_files = [d["filename"] for d in offers]
    columns, rows = build_comparison_table(
        extracted_data, name_mapping, all_docs, spec_files, offer_files
    )
    print(f"✅ Table: {len(rows)} rows × {len(columns)} columns")

    print("\n" + "=" * 60)
    print("STAGE 4: Generating conclusion")
    print("=" * 60)

    conclusion = generate_conclusion(rows, specs, offers)
    print("✅ Stage 4 complete.")

    return {"columns": columns, "rows": rows, "conclusion": conclusion}


# -----------------------------------------------------------------------
# Multi-Device Entry Point  (used by /api/analyze-multi)
# -----------------------------------------------------------------------

def analyze_multi_device(specs: List[dict], offers: List[dict]) -> dict:
    """
    Main entry point for the multi-device flow.

    Each spec document = one device.
    All offer documents = vendors compared against every device.

    New in this version:
    - Table columns: [Parameter, Specification, vendor1..N, Notes]
    - Each row has {vendor}_status fields: SATISFIES / DOES NOT SATISFY /
      NOT SPECIFIED / INFORMATIONAL
    - Compliance scores are based on SATISFIES count, not string equality
    """
    offer_files = [d["filename"] for d in offers]

    # ── Process each device spec ──────────────────────────────────────────
    # Vendor offers are extracted PER SPEC so the LLM focuses only on the
    # section of each offer that corresponds to the current device, rather
    # than mixing parameters from all devices in a multi-device offer PDF.
    devices: List[dict] = []

    for spec_idx, spec_doc in enumerate(specs):
        print(f"\n{'=' * 60}")
        print(f"DEVICE {spec_idx + 1}/{len(specs)}: {spec_doc['filename']}")
        print("=" * 60)

        # Derive a human-readable device name from the spec filename
        # (strip extension, e.g. "RE001.pdf" → "RE001")
        device_hint = os.path.splitext(spec_doc["filename"])[0]
        print(f"  🎯 Device hint: '{device_hint}'")

        # Extract spec parameters using the spec-optimised prompt
        print(f"\n📄 Extracting spec: {spec_doc['filename']}")
        spec_extracted = extract_parameters(spec_doc, is_spec=True)

        # Extract vendor offers scoped to this device
        print(f"\n📄 Extracting vendor offers for '{device_hint}'...")
        extracted_data: Dict[str, List[Dict[str, str]]] = {
            spec_doc["filename"]: spec_extracted
        }
        for offer_doc in offers:
            print(f"\n  📄 Offer: {offer_doc['filename']}")
            extracted_data[offer_doc["filename"]] = extract_parameters(
                offer_doc, device_hint=device_hint
            )

        # Normalize names (per-device scope keeps mappings clean)
        all_docs_for_device = [spec_doc] + offers
        all_names_ordered: List[str] = []
        seen_lower: set = set()
        for doc in all_docs_for_device:
            for p in extracted_data.get(doc["filename"], []):
                n = p["name"].strip()
                if n.lower() not in seen_lower:
                    all_names_ordered.append(n)
                    seen_lower.add(n.lower())

        name_mapping = normalize_parameter_names(all_names_ordered)
        print(
            f"✅ Normalized to "
            f"{len({v for v in name_mapping.values()})} canonical parameters"
        )

        # Build comparison table (new multi-device version)
        print(f"\n📊 Building comparison table...")
        columns, rows = build_comparison_table_multi(
            extracted_data,
            name_mapping,
            spec_doc,
            all_docs_for_device,
            offer_files,
        )
        print(f"✅ Table: {len(rows)} rows × {len(columns)} columns")

        # Run compliance checks (rule-based + LLM fallback)
        print(f"\n🔍 Running compliance checks for '{spec_doc['filename']}'...")
        check_all_compliance(rows, offer_files)

        # Generate Notes from compliance statuses
        for row in rows:
            row["Notes"] = generate_compliance_notes(row, offer_files)

        # Drop rows where BOTH the spec value AND all vendor values are
        # missing — these are genuinely empty rows that add no information.
        # Rows where the spec has a requirement but vendors are silent are
        # kept (they show as NOT SPECIFIED, which is meaningful gap data).
        before = len(rows)
        rows = [
            row for row in rows
            if not (
                _is_missing(row.get("Specification", "—")) and
                all(_is_missing(row.get(v, "—")) for v in offer_files)
            )
        ]
        print(f"✅ Compliance done — removed {before - len(rows)} fully-empty rows "
              f"({len(rows)} rows remaining).")

        # Generate per-device conclusion + scores + pros/cons
        print(f"\n📝 Generating conclusion for '{spec_doc['filename']}'...")
        conclusion_data = generate_device_conclusion(
            spec_doc["filename"], rows, spec_doc["filename"], offer_files
        )

        devices.append({
            "device_name":        spec_doc["filename"],
            "columns":            columns,
            "rows":               rows,
            "conclusion":         conclusion_data["conclusion"],
            "recommended_vendor": conclusion_data.get("recommended_vendor", ""),
            "compliance_scores":  conclusion_data.get("compliance_scores", {}),
            "pros":               conclusion_data.get("pros", {}),
            "cons":               conclusion_data.get("cons", {}),
        })

    # ── Stage 3: Overall conclusion ───────────────────────────────────────
    print("\n" + "=" * 60)
    print("STAGE FINAL: Generating overall procurement conclusion")
    print("=" * 60)

    overall = generate_overall_conclusion(devices, offer_files)
    print("✅ Done.")

    return {
        "devices":            devices,
        "overall_conclusion": overall,
        "offer_files":        offer_files,
    }


# =======================================================================
# CHAT / Q&A ENGINE
# =======================================================================

# Separate LLM instance — plain text output (no JSON format)
_chat_llm = OllamaLLM(
    model=MODEL,
    temperature=0.15,
    num_ctx=NUM_CTX,
    num_predict=1024,
    num_thread=NUM_THREAD,
)

_chat_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a senior technical procurement analyst. You have access to a detailed vendor compliance analysis report shown below. Answer the user's question using ONLY the data in this report. Be specific — cite parameter names, values, and compliance statuses. Keep your answer concise (3–6 sentences). If the question cannot be answered from the data, say so clearly.

ANALYSIS REPORT:
{context}
<|eot_id|><|start_header_id|>user<|end_header_id|>
{question}
<|eot_id|><|start_header_id|>assistant<|end_header_id|>""",
    input_variables=["context", "question"],
)


def _build_chat_context(analysis: dict) -> str:
    """
    Condense the full analysis result into a compact text block
    the LLM can reason over within the context window.
    """
    lines: List[str] = []

    offer_files = analysis.get("offer_files", [])
    overall     = analysis.get("overall_conclusion", "")

    lines.append(f"OVERALL CONCLUSION: {overall}")
    lines.append(f"VENDORS EVALUATED: {', '.join(offer_files)}")
    lines.append("")

    for device in analysis.get("devices", []):
        lines.append(f"=== DEVICE: {device['device_name']} ===")

        scores = device.get("compliance_scores", {})
        for vendor, score in scores.items():
            lines.append(f"  Compliance — {vendor}: {score}%")

        rec = device.get("recommended_vendor", "")
        if rec:
            lines.append(f"  RECOMMENDED VENDOR: {rec}")

        lines.append(f"  CONCLUSION: {device.get('conclusion', '')}")
        lines.append("")

        columns   = device.get("columns", [])
        rows      = device.get("rows", [])[:60]   # cap to keep within context
        offer_cols = [c for c in columns if c not in ("Parameter", "Specification", "Notes")]

        lines.append("  PARAMETER TABLE:")
        for row in rows:
            param = row.get("Parameter", "")
            spec  = row.get("Specification", "—")
            vendor_parts = []
            for v in offer_cols:
                val    = row.get(v, "—")
                status = row.get(f"{v}_status", "")
                fit    = row.get(f"{v}_range_fit")
                tag    = f"[{status}]" + (f"[{fit}% range]" if fit is not None else "")
                vendor_parts.append(f"{v}={val}{tag}")
            lines.append(f"    {param}: spec={spec} | {' | '.join(vendor_parts)}")

        lines.append("")

    return "\n".join(lines)


def answer_question(question: str, analysis: dict) -> str:
    """
    Answer a natural-language question about the analysis using the LLM.
    Returns a plain-text answer string.
    """
    context = _build_chat_context(analysis)
    print(f"\n💬 Chat question: {question!r}  (context {len(context)} chars)")

    try:
        chain  = _chat_prompt | _chat_llm
        answer = chain.invoke({"context": context, "question": question})
        return str(answer).strip()
    except Exception as e:
        print(f"⚠️  Chat LLM failed: {e}")
        return "I was unable to generate an answer. Please try again."
