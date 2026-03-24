import os
import pandas as pd
import fitz  # PyMuPDF
from docx import Document

def parse_document(file_path: str) -> str:
    """Routes the document to the correct parser based on extension."""
    ext = os.path.splitext(file_path)[1].lower()
    
    if ext == '.pdf':
        return parse_pdf(file_path)
    elif ext == '.docx':
        return parse_docx(file_path)
    elif ext == '.csv':
        return parse_csv(file_path)
    else:
        raise ValueError(f"Unsupported file format: {ext}")

def parse_pdf(file_path: str) -> str:
    """Extracts text from PDF documents."""
    text_content = []
    with fitz.open(file_path) as pdf:
        for page_num in range(len(pdf)):
            page = pdf[page_num]
            text_content.append(page.get_text("text"))
    return "\n".join(text_content)

def parse_docx(file_path: str) -> str:
    """Extracts text from Word documents."""
    doc = Document(file_path)
    return "\n".join([paragraph.text for paragraph in doc.paragraphs])

def parse_csv(file_path: str) -> str:
    """Converts CSV tables into a structured markdown/text format, with robust error handling for messy files."""
    import os
    encodings_to_try = ['utf-8', 'latin1', 'cp1252', 'iso-8859-1']
    
    for encoding in encodings_to_try:
        try:
            # sep=None and engine='python' tells pandas to auto-detect the delimiter
            # on_bad_lines='skip' tells it to ignore rows with mismatched column counts
            df = pd.read_csv(
                file_path, 
                encoding=encoding, 
                sep=None, 
                engine='python',
                on_bad_lines='skip'
            )
            return df.to_markdown(index=False)
        except UnicodeDecodeError:
            continue # Try the next encoding
        except Exception:
            continue # Try next encoding or fallback

    # ULTIMATE FALLBACK: If pandas completely fails to parse it as a table, 
    # we will just read the raw text. Ollama is smart enough to read raw CSV text!
    try:
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            return f.read()
    except Exception as e:
        raise ValueError(f"Completely failed to read CSV '{os.path.basename(file_path)}'.")