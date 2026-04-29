from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import base64
import os

from core.document_parser import parse_document
from core.llm_engine import analyze_specifications, analyze_multi_device, answer_question

os.makedirs("uploads", exist_ok=True)

app = FastAPI(title="Technical Auditor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class FileData(BaseModel):
    name: str
    content: str  # Base64-encoded file bytes


class AnalyzeRequest(BaseModel):
    specs: List[FileData]
    offers: List[FileData]


class ChatRequest(BaseModel):
    question: str
    context: dict   # the full analysis result returned by /api/analyze-multi


def decode_and_parse(file_list: List[FileData]) -> List[dict]:
    """
    Decode base64 files, write to disk, parse to plaintext.
    Returns list of {"filename": str, "content": str}.
    """
    results = []
    for item in file_list:
        try:
            file_bytes = base64.b64decode(item.content)
            file_path  = os.path.join("uploads", item.name)

            with open(file_path, "wb") as f:
                f.write(file_bytes)

            text = parse_document(file_path)

            if not text or not text.strip():
                print(f"⚠️  Empty content after parsing: {item.name}")
                continue

            print(f"✅ Parsed: {item.name}  ({len(text):,} chars)")
            results.append({"filename": item.name, "content": text})

        except Exception as e:
            print(f"❌ Failed to process {item.name}: {e}")

    return results


# ── Legacy single-table endpoint (kept for backwards compatibility) ──────

@app.post("/api/analyze")
async def analyze_documents(request: AnalyzeRequest):
    if not request.specs and not request.offers:
        raise HTTPException(status_code=400, detail="No files provided.")

    parsed_specs  = decode_and_parse(request.specs)
    parsed_offers = decode_and_parse(request.offers)

    if not parsed_specs and not parsed_offers:
        raise HTTPException(
            status_code=400,
            detail="No readable content found in any uploaded file.",
        )

    result = analyze_specifications(parsed_specs, parsed_offers)
    return {"status": "success", "data": result}


# ── Multi-device endpoint (one table per spec file, vs all offer files) ──

@app.post("/api/analyze-multi")
async def analyze_multi_documents(request: AnalyzeRequest):
    """
    Each spec file is treated as a separate device.
    All offer files are compared against every device.

    Response shape:
    {
        "status": "success",
        "data": {
            "devices": [
                {
                    "device_name": str,
                    "columns": [...],
                    "rows": [...],
                    "conclusion": str,
                    "recommended_vendor": str,
                    "compliance_scores": { vendor_filename: float },
                    "pros": { vendor_filename: [str] },
                    "cons": { vendor_filename: [str] }
                }
            ],
            "overall_conclusion": str,
            "offer_files": [str]
        }
    }
    """
    if not request.specs:
        raise HTTPException(
            status_code=400,
            detail="At least one device specification file is required.",
        )
    if not request.offers:
        raise HTTPException(
            status_code=400,
            detail="At least one vendor offer file is required.",
        )

    parsed_specs  = decode_and_parse(request.specs)
    parsed_offers = decode_and_parse(request.offers)

    if not parsed_specs:
        raise HTTPException(
            status_code=400,
            detail="No readable content found in specification files.",
        )
    if not parsed_offers:
        raise HTTPException(
            status_code=400,
            detail="No readable content found in vendor offer files.",
        )

    result = analyze_multi_device(parsed_specs, parsed_offers)
    return {"status": "success", "data": result}


@app.post("/api/chat")
async def chat(request: ChatRequest):
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    if not request.context:
        raise HTTPException(status_code=400, detail="No analysis context provided.")

    answer = answer_question(request.question.strip(), request.context)
    return {"answer": answer}


@app.get("/health")
def health():
    return {"status": "ok"}