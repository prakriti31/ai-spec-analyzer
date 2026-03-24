from langchain_community.llms import Ollama
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import JsonOutputParser
from pydantic import BaseModel, Field
from typing import List, Dict, Any

# 1. Completely Dynamic, Flat Schema. No hardcoded file structures.
class AIAnalysis(BaseModel):
    columns: List[str] = Field(description="The headers. Start with 'Parameter', then list the filenames found, then end with 'Notes'.")
    rows: List[Dict[str, Any]] = Field(description="The data rows. Each row is a flat dictionary where the keys are the exact column names.")
    conclusion: str = Field(description="Final verdict.")

# Keep num_ctx high so it can read all 5 files
llm = Ollama(model="llama3", format="json", temperature=0.0, num_ctx=8192) 
parser = JsonOutputParser(pydantic_object=AIAnalysis)

def analyze_specifications(specs_data: list, offers_data: list) -> dict:
    all_docs = specs_data + offers_data
    
    if not all_docs:
        return {"columns": [], "rows": [], "conclusion": "No documents provided."}

    combined_text = "\n\n".join([f"--- FILE: {d['filename']} ---\n{d['content']}" for d in all_docs])
    file_names_list = [d['filename'] for d in all_docs]

    prompt = PromptTemplate(
        template="""
        You are a lead industrial engineer. Analyze these documents and build a comparison table.
        
        CRITICAL RULES:
        1. CREATE YOUR OWN COLUMNS: Your `columns` array must include 'Parameter', the filenames you see, and 'Notes'.
        2. FLAT ROWS: Your `rows` array must contain dictionaries. The keys of these dictionaries MUST exactly match your `columns` array.
        3. EXTRACT EVERYTHING: Create a row for every technical parameter found. If a file is missing a parameter, use the value "Not Specified".
        4. Output strictly valid JSON.
        
        Files to Analyze: {file_names}
        
        Document Contents:
        {documents}
        
        SCHEMA INSTRUCTIONS:
        {format_instructions}
        """,
        input_variables=["file_names", "documents"],
        partial_variables={"format_instructions": parser.get_format_instructions()},
    )

    try:
        chain = prompt | llm | parser
        return chain.invoke({
            "file_names": ", ".join(file_names_list), 
            "documents": combined_text
        })
    except Exception as e:
        print(f"Failed to parse LLM output. Error: {str(e)}")
        return {
            "columns": [],
            "rows": [],
            "conclusion": f"Backend parsing error. Please check the FastAPI terminal."
        }