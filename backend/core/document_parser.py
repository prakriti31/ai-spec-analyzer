"""
document_parser.py

Reads a file from disk and returns its plain-text content.
Handles: CSV (UTF-8, Latin-1, CP1252, UTF-16), TXT, PDF, DOCX, XLSX.

The most common failure mode with CSVs from Windows is a non-UTF-8
encoding (cp1252 / latin-1).  We try a chain of encodings and fall
back to latin-1 with replacement characters as a last resort — so we
ALWAYS return something the LLM can read.
"""

import os
import csv
import chardet


# ── Encoding candidates (tried in order) ──────────────────────────────
_ENCODINGS = ["utf-8-sig", "utf-8", "cp1252", "latin-1", "utf-16", "ascii"]


def _read_text_file(path: str) -> str:
    """Read any plain-text file trying multiple encodings."""
    # 1. Let chardet sniff the encoding from raw bytes
    with open(path, "rb") as f:
        raw = f.read()

    detected = chardet.detect(raw)
    detected_enc = detected.get("encoding") or ""
    confidence  = detected.get("confidence") or 0.0

    # Build a priority list: detected first (if confident), then our fallbacks
    candidates = []
    if detected_enc and confidence >= 0.60:
        candidates.append(detected_enc)
    candidates.extend(_ENCODINGS)

    # Deduplicate while preserving order
    seen = set()
    ordered = []
    for enc in candidates:
        key = enc.lower().replace("-", "").replace("_", "")
        if key not in seen:
            seen.add(key)
            ordered.append(enc)

    for enc in ordered:
        try:
            text = raw.decode(enc)
            print(f"  📄 Decoded '{os.path.basename(path)}' with encoding: {enc}")
            return text
        except (UnicodeDecodeError, LookupError):
            continue

    # Absolute last resort — decode with replacement so we never crash
    print(f"  ⚠️  All encodings failed for '{os.path.basename(path)}', using latin-1 with replacement.")
    return raw.decode("latin-1", errors="replace")


def _parse_csv(path: str) -> str:
    """
    Parse a CSV (comma or semicolon separated) into clean key: value lines.
    Returns a human-readable string suitable for an LLM.
    """
    raw_text = _read_text_file(path)

    # Auto-detect delimiter
    sample = raw_text[:4096]
    semicolons = sample.count(";")
    commas     = sample.count(",")
    tabs       = sample.count("\t")

    delimiter = ";"
    if commas >= semicolons and commas >= tabs:
        delimiter = ","
    elif tabs > semicolons and tabs > commas:
        delimiter = "\t"

    try:
        reader = csv.reader(raw_text.splitlines(), delimiter=delimiter)
        lines  = []

        for row in reader:
            # Strip whitespace from every cell
            row = [cell.strip() for cell in row]
            # Remove completely empty cells
            non_empty = [c for c in row if c]

            if not non_empty:
                continue

            if len(non_empty) == 1:
                lines.append(non_empty[0])

            elif len(non_empty) == 2:
                lines.append(f"{non_empty[0]}: {non_empty[1]}")

            else:
                # First cell looks like a key if it has no digits or is short
                # Either way, join as "key: val1 val2 ..."
                key   = non_empty[0]
                value = "  |  ".join(non_empty[1:])
                lines.append(f"{key}: {value}")

        result = "\n".join(lines)
        if result.strip():
            return result

    except Exception as e:
        print(f"  ⚠️  CSV parsing error for '{os.path.basename(path)}': {e}")

    # If structured parsing failed, return raw text — still better than nothing
    return raw_text


def _clean_cell_value(key: str, value: str) -> str:
    """
    Fix pdfplumber's tendency to repeat the key text at the start of the value.

    Example raw output:
      "Max Operating Zone Temperature: Max Operating Zone Temperature: 1200 °C"
    Becomes:
      "Max Operating Zone Temperature: 1200 °C"
    """
    if not key or not value:
        return value
    key_s = key.strip()
    val_s = value.strip()
    if val_s.lower().startswith(key_s.lower()):
        tail = val_s[len(key_s):].lstrip(":").lstrip(";").strip()
        if tail:          # only clean if something meaningful remains
            return tail
    return value


def _parse_pdf(path: str) -> str:
    """
    Parse a PDF using pdfplumber.  For each page, structured table rows are
    extracted first (producing clean 'key: value' lines the LLM can parse
    reliably); plain text is appended for non-table content.
    Falls back to pypdf when pdfplumber is not installed.
    """
    try:
        import pdfplumber

        all_lines: list = []

        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                page_lines:    list = []
                table_strings: set  = set()   # deduplicate against plain text

                # 1. Structured table extraction — best for spec sheets
                try:
                    tables = page.extract_tables() or []
                except Exception:
                    tables = []

                for table in tables:
                    for row in table:
                        cells = [
                            str(c).strip()
                            for c in row
                            if c is not None and str(c).strip()
                        ]
                        if len(cells) == 2:
                            value   = _clean_cell_value(cells[0], cells[1])
                            line    = f"{cells[0]}: {value}"
                            page_lines.append(line)
                            table_strings.add(cells[0].lower())
                            table_strings.add(value.lower())
                        elif len(cells) > 2:
                            key   = cells[0]
                            value = _clean_cell_value(key, "  |  ".join(cells[1:]))
                            line  = f"{key}: {value}"
                            page_lines.append(line)
                            table_strings.add(key.lower())
                        elif cells:
                            page_lines.append(cells[0])

                # 2. Plain text for non-table content
                try:
                    text = page.extract_text() or ""
                except Exception:
                    text = ""

                if text.strip():
                    if not tables:
                        # No tables found on this page — use full text
                        page_lines.append(text.strip())
                    else:
                        # Add lines that are NOT already captured by table extraction
                        for line in text.splitlines():
                            line = line.strip()
                            if (line
                                    and not line.isdigit()
                                    and line.lower() not in table_strings):
                                page_lines.append(line)

                if page_lines:
                    all_lines.extend(page_lines)
                    all_lines.append("")  # blank separator between pages

        result = "\n".join(all_lines).strip()
        if result:
            return result

    except ImportError:
        pass

    # pypdf fallback
    try:
        import pypdf
        text_parts = []
        with open(path, "rb") as f:
            reader = pypdf.PdfReader(f)
            for page in reader.pages:
                t = page.extract_text()
                if t:
                    text_parts.append(t.strip())
        return "\n\n".join(text_parts)
    except Exception as e:
        print(f"  ❌ PDF parse error for '{os.path.basename(path)}': {e}")
        return ""


def _parse_docx(path: str) -> str:
    try:
        from docx import Document
        doc  = Document(path)
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    except Exception as e:
        print(f"  ❌ DOCX parse error for '{os.path.basename(path)}': {e}")
        return ""


def _parse_xlsx(path: str) -> str:
    try:
        import openpyxl
        wb   = openpyxl.load_workbook(path, data_only=True)
        lines = []
        for sheet in wb.worksheets:
            lines.append(f"[Sheet: {sheet.title}]")
            for row in sheet.iter_rows(values_only=True):
                cells = [str(c).strip() for c in row if c is not None and str(c).strip()]
                if cells:
                    lines.append("  |  ".join(cells))
        return "\n".join(lines)
    except Exception as e:
        print(f"  ❌ XLSX parse error for '{os.path.basename(path)}': {e}")
        return ""


# ── Public API ─────────────────────────────────────────────────────────

def parse_document(file_path: str) -> str:
    """
    Parse any supported document and return plain text.
    Raises ValueError if the file type is unsupported.
    """
    ext = os.path.splitext(file_path)[1].lower()

    parsers = {
        ".csv":  _parse_csv,
        ".txt":  _read_text_file,
        ".pdf":  _parse_pdf,
        ".docx": _parse_docx,
        ".xlsx": _parse_xlsx,
        ".tsv":  _parse_csv,   # handled by delimiter auto-detect
    }

    parser = parsers.get(ext)
    if parser is None:
        raise ValueError(f"Unsupported file type: '{ext}'")

    content = parser(file_path)

    if not content or not content.strip():
        raise ValueError(f"No content extracted from '{os.path.basename(file_path)}'")

    return content