from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List
import os
import shutil

from core.document_parser import parse_document
from core.llm_engine import analyze_specifications

app = FastAPI(title="AI Spec Analyzer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@app.post("/api/analyze")
async def analyze_documents(
    # FIX: Use default=[] so FastAPI doesn't panic if the field is missing
    specs: List[UploadFile] = File(default=[]),
    offers: List[UploadFile] = File(default=[])
):
    # Failsafe if the frontend somehow bypasses validation
    if not specs and not offers:
        raise HTTPException(status_code=400, detail="Must provide at least one document.")

    try:
        parsed_specs = []
        parsed_offers = []

        # Only process specs if they were provided
        if specs:
            for file in specs:
                file_path = os.path.join(UPLOAD_DIR, file.filename)
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file.file, buffer)
                text_content = parse_document(file_path)
                parsed_specs.append({"filename": file.filename, "content": text_content})

        # Only process offers if they were provided
        if offers:
            for file in offers:
                file_path = os.path.join(UPLOAD_DIR, file.filename)
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file.file, buffer)
                text_content = parse_document(file_path)
                parsed_offers.append({"filename": file.filename, "content": text_content})

        analysis_results = analyze_specifications(parsed_specs, parsed_offers)
        
        return {"status": "success", "data": analysis_results}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))