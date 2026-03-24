from fpdf import FPDF
import os

class PDFReport(FPDF):
    def header(self):
        self.set_font('helvetica', 'B', 15)
        self.set_text_color(47, 47, 47) # Dark Grey
        self.cell(0, 10, 'AI Spec Analyzer - Final Report', border=0, ln=1, align='C')
        self.ln(5)

    def footer(self):
        self.set_y(-15)
        self.set_font('helvetica', 'I', 8)
        self.cell(0, 10, f'Page {self.page_no()}', 0, 0, 'C')

def generate_pdf_report(filenames: list, analysis_text: str, output_filename="report.pdf"):
    """Generates a PDF containing the filenames and the AI analysis."""
    pdf = PDFReport()
    pdf.add_page()
    
    # Filenames Section
    pdf.set_font("helvetica", 'B', 12)
    pdf.cell(0, 10, "Analyzed Documents:", ln=1)
    pdf.set_font("helvetica", '', 10)
    for name in filenames:
        pdf.cell(0, 8, f"- {name}", ln=1)
    
    pdf.ln(10)
    
    # Analysis Section
    pdf.set_font("helvetica", 'B', 12)
    pdf.cell(0, 10, "Analysis Conclusion:", ln=1)
    pdf.set_font("helvetica", '', 10)
    
    # Multi_cell handles text wrapping
    pdf.multi_cell(0, 6, analysis_text)
    
    os.makedirs("reports", exist_ok=True)
    filepath = os.path.join("reports", output_filename)
    pdf.output(filepath)
    return filepath