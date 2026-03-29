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
# LLM Configuration
# -----------------------------------------------------------------------

# -----------------------------------------------------------------------
# Central Configuration — edit here, nowhere else
# -----------------------------------------------------------------------

# Ollama model to use.
# Options (uncomment the one you want):
#   "llama3.1:8b"        ~5 GB RAM  — fastest, recommended for CPU
#   "mistral:7b"         ~4 GB RAM  — also great for structured extraction
#   "llama3:70b-instruct-q4_0"  ~38 GB RAM  — highest accuracy, slowest
MODEL = os.environ.get("AUDITOR_MODEL", "llama3.1:8b")

# Context window size. 8192 comfortably fits most CSVs.
# Increase to 16384 if your documents are very long.
NUM_CTX = int(os.environ.get("AUDITOR_NUM_CTX", 8192))

# Max tokens the model will generate per response.
NUM_PREDICT = int(os.environ.get("AUDITOR_NUM_PREDICT", 4096))

# CPU threads. Set to your physical core count (or slightly below).
# Detected automatically from os.cpu_count() if not overridden.
NUM_THREAD = int(os.environ.get("AUDITOR_NUM_THREAD", max(1, (os.cpu_count() or 4) - 1)))

# Fuzzy matching threshold for parameter name normalisation (0–1).
# Lower = more aggressive merging; raise if unrelated params are being merged.
FUZZY_THRESHOLD = float(os.environ.get("AUDITOR_FUZZY_THRESHOLD", 0.82))

# Minimum similarity score for the per-cell fuzzy fallback lookup (0–1).
FUZZY_CELL_MIN = float(os.environ.get("AUDITOR_FUZZY_CELL_MIN", 0.75))

# Number of extraction retries per document before giving up.
EXTRACT_RETRIES = int(os.environ.get("AUDITOR_EXTRACT_RETRIES", 3))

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

# Characters that confuse LLMs or break JSON serialisation
_UNICODE_REPLACEMENTS = {
    "\u00b0": " degrees",   # °  (the crashing byte: 0xb0 in cp1252)
    "\u00b5": "u",          # µ  micro
    "\u00d7": "x",          # ×  multiplication
    "\u00f8": "0",          # ø  diameter symbol
    "\u2013": "-",          # –  en-dash
    "\u2014": "-",          # —  em-dash
    "\u2019": "'",          # '  right single quote
    "\u201c": '"',          # "  left double quote
    "\u201d": '"',          # "  right double quote
    "\u2212": "-",          # −  minus sign
    "\u00b1": "+/-",        # ±
    "\u2264": "<=",         # ≤
    "\u2265": ">=",         # ≥
    "\u03a9": "Ohm",        # Ω
    "\u03bc": "u",          # μ  micro (Greek)
    "\u00ae": "(R)",        # ®
    "\u2122": "(TM)",       # ™
}

def sanitise_text(text: str) -> str:
    """Replace problematic Unicode chars, strip non-printable controls."""
    for char, replacement in _UNICODE_REPLACEMENTS.items():
        text = text.replace(char, replacement)

    # Drop remaining non-printable control chars (keep newlines/tabs)
    text = re.sub(r"[^\x09\x0A\x0D\x20-\x7E\x80-\xFF]", " ", text)

    # Collapse runs of 3+ blank lines to a single blank line
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


# -----------------------------------------------------------------------
# Extraction Prompt
# -----------------------------------------------------------------------

extract_prompt = PromptTemplate(
    template="""<|begin_of_text|><|start_header_id|>system<|end_header_id|>
You are a forensic technical auditor with one job: extract EVERY technical parameter from a document.

RULES — FOLLOW EXACTLY:
1. Extract EVERY parameter, value, measurement, rating, tolerance, certification, note, model number, date, quantity — EVERYTHING.
2. Do NOT summarize. Do NOT skip. Do NOT group.
3. Each parameter is a separate entry in the list.
4. If a value is missing or unknown, write "N/A" as the value.
5. Output ONLY valid JSON. No prose. No markdown. No extra text.

REQUIRED FORMAT:
{{
  "parameters": [
    {{"name": "Parameter Name", "value": "Exact Value"}},
    {{"name": "Another Parameter", "value": "Its Value"}}
  ]
}}

<|eot_id|><|start_header_id|>user<|end_header_id|>
FILE: {filename}

CONTENT:
{document}

<|eot_id|><|start_header_id|>assistant<|end_header_id|>""",
    input_variables=["document", "filename"],
)


# -----------------------------------------------------------------------
# Conclusion Prompt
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
# Robust JSON Parser
# -----------------------------------------------------------------------

def parse_json_safely(raw) -> Optional[dict]:
    """Try multiple strategies to extract a JSON dict from LLM output."""
    if isinstance(raw, dict):
        return raw

    text = str(raw).strip()

    # Strategy 1: direct parse
    try:
        return json.loads(text)
    except Exception:
        pass

    # Strategy 2: find outermost { }
    start = text.find("{")
    end   = text.rfind("}") + 1
    if start >= 0 and end > start:
        try:
            return json.loads(text[start:end])
        except Exception:
            pass

    # Strategy 3: strip markdown fences
    cleaned = re.sub(r"```(?:json)?", "", text).strip()
    try:
        return json.loads(cleaned)
    except Exception:
        pass

    return None


# -----------------------------------------------------------------------
# Extraction with Retry
# -----------------------------------------------------------------------

def extract_parameters(doc: dict, retries: int = EXTRACT_RETRIES) -> List[Dict[str, str]]:
    """
    Run the extraction prompt on a single document.
    Returns a list of {"name": ..., "value": ...} dicts.
    """
    # document_parser already handles encoding; we sanitise remaining Unicode
    cleaned = sanitise_text(doc["content"])

    print(f"\n  📝 Content preview (first 400 chars):\n  {cleaned[:400]}\n")

    chain = extract_prompt | llm

    for attempt in range(1, retries + 1):
        try:
            raw = chain.invoke({"document": cleaned, "filename": doc["filename"]})
            print(f"  [attempt {attempt}] raw output preview: {str(raw)[:300]}")

            parsed = parse_json_safely(raw)
            if parsed is None:
                raise ValueError("Could not parse JSON from LLM output")

            params = parsed.get("parameters", [])

            valid = [
                p for p in params
                if isinstance(p, dict)
                and "name" in p
                and "value" in p
                and str(p["name"]).strip()
            ]

            if len(valid) == 0:
                raise ValueError(
                    f"Parsed JSON has 0 valid parameters (raw count: {len(params)})"
                )

            print(f"  ✅ Extracted {len(valid)} parameters from '{doc['filename']}'")
            return valid

        except Exception as e:
            print(f"  ⚠️  Attempt {attempt}/{retries} failed for '{doc['filename']}': {e}")

    print(f"  ❌ All {retries} attempts failed for '{doc['filename']}'. Returning empty list.")
    return []


# -----------------------------------------------------------------------
# Fuzzy Parameter Normalization
# -----------------------------------------------------------------------

def string_similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower().strip(), b.lower().strip()).ratio()


def normalize_parameter_names(
    all_names: List[str],
    threshold: float = FUZZY_THRESHOLD,
) -> Dict[str, str]:
    """
    Groups similar parameter names and returns a mapping:
      original_name -> canonical_name  (longest in the group)
    """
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
# Notes Generator (pure Python — no LLM needed)
# -----------------------------------------------------------------------

def _extract_number(text: str) -> Optional[float]:
    """Pull the first numeric value out of a string, e.g. '12.5 V' → 12.5"""
    m = re.search(r"[-+]?\d+(?:[.,]\d+)?", text.replace(",", "."))
    return float(m.group().replace(",", ".")) if m else None


def generate_notes(
    row: Dict[str, str],
    spec_files: List[str],
    offer_files: List[str],
) -> str:
    """
    Produce a concise audit note for a single parameter row.

    Handles three modes:
      A) Spec vs Offer comparison  (both sides populated)
      B) Spec-only or Offer-only   (only one side uploaded — compare across all files)
      C) No files at all           (should not normally occur)
    """
    spec_vals  = {f: row.get(f, "—") for f in spec_files}
    offer_vals = {f: row.get(f, "—") for f in offer_files}

    present_specs  = {f: v for f, v in spec_vals.items()  if v != "—"}
    present_offers = {f: v for f, v in offer_vals.items() if v != "—"}
    missing_offers = [f for f in offer_files if row.get(f, "—") == "—"]
    missing_specs  = [f for f in spec_files  if row.get(f, "—") == "—"]

    # ── MODE B: Only one side uploaded — do a peer comparison ────────────
    # This covers the case where all files were put in the same bucket
    # (all specs, or all offers) so we compare them all against each other.
    if not offer_files or not spec_files:
        all_files  = spec_files + offer_files
        all_vals   = {f: row.get(f, "—") for f in all_files}
        present    = {f: v for f, v in all_vals.items() if v != "—"}
        missing    = [f for f, v in all_vals.items()    if v == "—"]

        if not present:
            return "⚠️ Not present in any file"

        unique_vals = list(dict.fromkeys(v.lower().strip() for v in present.values()))

        if missing:
            missing_str = ", ".join(missing)
            if len(unique_vals) == 1:
                return f"⚠️ Missing in: {missing_str}"
            else:
                diffs = " | ".join(f"{f}: {v}" for f, v in present.items())
                return f"❌ Values differ — {diffs} | Missing: {missing_str}"

        if len(unique_vals) == 1:
            return "✅ Identical across all files"

        # Values differ across files
        diffs = " | ".join(f"{f}: {v}" for f, v in present.items())
        return f"❌ Values differ — {diffs}"

    # ── MODE A: Spec vs Offer comparison ─────────────────────────────────

    # 1. Nothing anywhere
    if not present_specs and not present_offers:
        return "⚠️ Not documented in any file"

    # 2. No spec value — parameter comes only from offers
    if not present_specs:
        offered_by = ", ".join(present_offers.keys())
        return f"ℹ️ Not in spec — offered by: {offered_by}"

    # Reference value = first non-dash spec value
    ref_val = next(iter(present_specs.values()))
    ref_num = _extract_number(ref_val)

    notes: List[str] = []

    # 3. All offers missing
    if not present_offers:
        all_missing = ", ".join(missing_offers)
        return f"⚠️ Spec: {ref_val} | Not provided by: {all_missing}"

    # 4. Some offers missing
    if missing_offers:
        notes.append(f"⚠️ Missing in: {', '.join(missing_offers)}")

    # 5. Some spec files missing their value
    if missing_specs:
        notes.append(f"ℹ️ Spec gap in: {', '.join(missing_specs)}")

    # 6 & 7. Compare each offer against the spec reference
    mismatches: List[str] = []
    numeric_diffs: List[float] = []

    for fname, oval in present_offers.items():
        if oval.lower().strip() == ref_val.lower().strip():
            continue  # exact match — no complaint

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
        # All present offers matched and nothing is missing
        return "✅ All offers compliant"

    return " | ".join(notes)


# -----------------------------------------------------------------------
# Table Builder (pure Python — guaranteed complete)
# -----------------------------------------------------------------------

def build_comparison_table(
    extracted_data: Dict[str, List[Dict[str, str]]],
    name_mapping: Dict[str, str],
    all_docs: List[dict],
    spec_files: List[str],
    offer_files: List[str],
) -> tuple:
    """
    Returns (columns, rows).
      columns = ["Parameter", file1, file2, ..., "Notes"]
      rows    = list of dicts keyed by column name
    """
    file_names = [d["filename"] for d in all_docs]

    # Collect canonical params in stable insertion order
    canonical_seen: set        = set()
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

            # Pass 1: exact canonical match
            for p in params:
                mapped = name_mapping.get(p["name"].strip(), p["name"].strip())
                if mapped.lower() == canonical.lower():
                    v = str(p["value"]).strip()
                    value = v if v and v.lower() not in ("", "none", "null", "n/a") else "—"
                    break

            # Pass 2: fuzzy fallback
            if value == "—":
                best_score = FUZZY_CELL_MIN
                for p in params:
                    score = string_similarity(p["name"], canonical)
                    if score > best_score:
                        best_score = score
                        v = str(p["value"]).strip()
                        value = v if v and v.lower() not in ("", "none", "null", "n/a") else "—"

            row[filename] = value

        # ── Auto-populate Notes ──────────────────────────────────────────
        row["Notes"] = generate_notes(row, spec_files, offer_files)
        rows.append(row)

    return columns, rows


# -----------------------------------------------------------------------
# Conclusion Generator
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
                mismatches.append(
                    f"{row['Parameter']}: spec={spec_val}, {of}={ov}"
                )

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
        f"{len(mismatches)} parameter mismatches were detected between "
        f"specifications and vendor offers."
    )


# -----------------------------------------------------------------------
# Main Entry Point
# -----------------------------------------------------------------------

def analyze_specifications(
    specs: List[dict],
    offers: List[dict],
) -> dict:
    all_docs = specs + offers
    extracted_data: Dict[str, List[Dict[str, str]]] = {}

    # ── Stage 1: Extraction ──────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("STAGE 1: Extracting parameters from each document")
    print("=" * 60)

    for doc in all_docs:
        print(f"\n📄 Processing: {doc['filename']}")
        extracted_data[doc["filename"]] = extract_parameters(doc)

    total_raw = sum(len(v) for v in extracted_data.values())
    print(f"\n✅ Stage 1 complete. Total raw parameters extracted: {total_raw}")

    # ── Stage 2: Normalization ───────────────────────────────────────────
    print("\n" + "=" * 60)
    print("STAGE 2: Normalizing parameter names (fuzzy merge)")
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
    print(
        f"✅ Stage 2 complete. "
        f"{len(all_names_ordered)} raw names → {unique_canonical} canonical parameters"
    )

    # ── Stage 3: Build Table ─────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("STAGE 3: Building comparison table (pure Python)")
    print("=" * 60)

    spec_files  = [d["filename"] for d in specs]
    offer_files = [d["filename"] for d in offers]
    columns, rows = build_comparison_table(
        extracted_data, name_mapping, all_docs, spec_files, offer_files
    )
    print(f"✅ Stage 3 complete. Table: {len(rows)} rows × {len(columns)} columns")

    # ── Stage 4: Conclusion ──────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("STAGE 4: Generating audit conclusion")
    print("=" * 60)

    conclusion = generate_conclusion(rows, specs, offers)
    print("✅ Stage 4 complete.")

    return {
        "columns":    columns,
        "rows":       rows,
        "conclusion": conclusion,
    }