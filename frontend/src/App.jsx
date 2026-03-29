import React, { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import ComparisonTable from './components/ComparisonTable';

const MAX_FILES = 5;

export default function App() {
  const [specsFiles, setSpecsFiles]         = useState([]);
  const [offersFiles, setOffersFiles]       = useState([]);
  const [isAnalyzing, setIsAnalyzing]       = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [error, setError]                   = useState(null);
  const [stage, setStage]                   = useState('');

  // ── File → Base64 ──────────────────────────────────────────────────────
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload  = () =>
        resolve({ name: file.name, content: reader.result.split(',')[1] });
      reader.onerror = (err) => reject(err);
    });

  // ── Analysis Handler ───────────────────────────────────────────────────
  const handleAnalyze = async () => {
    if (specsFiles.length === 0 && offersFiles.length === 0) {
      setError('Please upload at least one file.');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);
    setError(null);
    setStage('Encoding files…');

    try {
      const specsData  = await Promise.all(specsFiles.map(fileToBase64));
      const offersData = await Promise.all(offersFiles.map(fileToBase64));

      setStage('Sending to LLM — extraction in progress…');

      const response = await fetch('http://localhost:8000/api/analyze', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ specs: specsData, offers: offersData }),
      });

      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(detail?.detail || `HTTP ${response.status}`);
      }

      setStage('Building comparison table…');
      const result = await response.json();

      if (result.status === 'success') {
        setAnalysisResult(result.data);
      } else {
        throw new Error('Backend returned an unsuccessful status.');
      }
    } catch (err) {
      console.error(err);
      setError(
        err.message.includes('fetch')
          ? 'Cannot reach backend. Make sure FastAPI is running on port 8000.'
          : err.message,
      );
    } finally {
      setIsAnalyzing(false);
      setStage('');
    }
  };

  // ── PDF Download ───────────────────────────────────────────────────────
  const handleDownloadPDF = () => {
    if (!analysisResult) return;

    const { columns, rows, conclusion } = analysisResult;
    const allFiles = [...specsFiles, ...offersFiles].map(f => f.name);
    const now      = new Date().toLocaleString();

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });

    // ── Page header ──────────────────────────────────────────────────────
    doc.setFillColor(30, 30, 30);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('AI Spec Analyzer — Audit Report', 14, 14);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated: ${now}`, doc.internal.pageSize.getWidth() - 14, 14, { align: 'right' });

    // ── File list ────────────────────────────────────────────────────────
    let cursorY = 30;
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');

    const specNames  = specsFiles.map(f => f.name);
    const offerNames = offersFiles.map(f => f.name);

    if (specNames.length > 0) {
      doc.text('Specification files:', 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(specNames.join('   |   '), 50, cursorY);
      cursorY += 7;
      doc.setFont('helvetica', 'bold');
    }

    if (offerNames.length > 0) {
      doc.text('Vendor offer files:', 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(offerNames.join('   |   '), 50, cursorY);
      cursorY += 7;
      doc.setFont('helvetica', 'bold');
    }

    // When all files were uploaded to one side, list them generically
    if (specNames.length === 0 && offerNames.length === 0 && allFiles.length > 0) {
      doc.text('Analysed files:', 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(allFiles.join('   |   '), 50, cursorY);
      cursorY += 7;
    }

    cursorY += 3; // small gap before table

    // ── Comparison table ─────────────────────────────────────────────────
    const tableHead = [columns];
    const tableBody = rows.map(row => columns.map(col => row[col] ?? '—'));

    // Color-code Notes column cells
    autoTable(doc, {
      head:      tableHead,
      body:      tableBody,
      startY:    cursorY,
      margin:    { left: 14, right: 14 },
      tableWidth: 'auto',
      styles: {
        fontSize:  7,
        cellPadding: 2.5,
        overflow:  'linebreak',
        valign:    'middle',
        textColor: [40, 40, 40],
      },
      headStyles: {
        fillColor:  [30, 30, 30],
        textColor:  [255, 255, 255],
        fontStyle:  'bold',
        fontSize:   7.5,
      },
      columnStyles: {
        // Parameter column — slightly wider & bold
        0: { fontStyle: 'bold', cellWidth: 45 },
        // Notes column — last column
        [columns.length - 1]: { cellWidth: 55 },
      },
      alternateRowStyles: {
        fillColor: [248, 248, 248],
      },
      // Color-code Notes cells based on content
      didParseCell(data) {
        if (data.column.index === columns.length - 1 && data.section === 'body') {
          const text = String(data.cell.raw || '');
          if (text.startsWith('❌') || text.includes('Mismatch')) {
            data.cell.styles.textColor = [180, 30, 30];
            data.cell.styles.fontStyle = 'bold';
          } else if (text.startsWith('⚠️') || text.includes('Missing')) {
            data.cell.styles.textColor = [180, 100, 0];
            data.cell.styles.fontStyle = 'bold';
          } else if (text.startsWith('✅') || text.startsWith('✓') || text.includes('Match') || text.includes('compliant') || text.includes('Identical')) {
            data.cell.styles.textColor = [30, 130, 60];
          } else if (text.startsWith('ℹ️') || text.includes('Offer-only') || text.includes('Not in spec')) {
            data.cell.styles.textColor = [60, 90, 180];
          }
        }
      },
      // Repeat header on every page
      showHead: 'everyPage',
    });

    // ── Conclusion section ───────────────────────────────────────────────
    const finalY = doc.lastAutoTable.finalY + 10;
    const pageW  = doc.internal.pageSize.getWidth();
    const pageH  = doc.internal.pageSize.getHeight();

    // If conclusion won't fit on current page, add a new one
    if (finalY > pageH - 40) {
      doc.addPage();
      doc.setFillColor(30, 30, 30);
      doc.rect(0, 0, pageW, 22, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('AI Spec Analyzer — Audit Report (continued)', 14, 14);
    }

    const conclusionY = finalY > pageH - 40 ? 30 : finalY;

    doc.setDrawColor(220, 220, 220);
    doc.setFillColor(250, 250, 250);
    doc.roundedRect(14, conclusionY, pageW - 28, 8, 2, 2, 'FD');

    doc.setTextColor(40, 40, 40);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Auditor Conclusion', 18, conclusionY + 5.5);

    const conclusionTextY = conclusionY + 13;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);

    const conclusionLines = doc.splitTextToSize(conclusion || '', pageW - 30);
    doc.text(conclusionLines, 14, conclusionTextY);

    // ── Stats footer on every page ───────────────────────────────────────
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 160);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Parameters: ${rows.length}   |   Documents: ${allFiles.length}   |   Page ${i} of ${totalPages}`,
        doc.internal.pageSize.getWidth() / 2,
        doc.internal.pageSize.getHeight() - 6,
        { align: 'center' },
      );
    }

    // ── Save ─────────────────────────────────────────────────────────────
    const timestamp = new Date().toISOString().slice(0, 10);
    doc.save(`audit-report-${timestamp}.pdf`);
  };

  const canAnalyze = (specsFiles.length > 0 || offersFiles.length > 0) && !isAnalyzing;

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow p-8 max-w-7xl mx-auto w-full">

        {/* Upload panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <FileUploader
            title="Technical Specifications"
            accept=".csv,.pdf,.docx,.txt,.xlsx"
            maxFiles={MAX_FILES}
            files={specsFiles}
            setFiles={setSpecsFiles}
          />
          <FileUploader
            title="Vendor Offers"
            accept=".csv,.pdf,.docx,.txt,.xlsx"
            maxFiles={MAX_FILES}
            files={offersFiles}
            setFiles={setOffersFiles}
          />
        </div>

        {/* Analyze button */}
        <div className="flex flex-col items-center gap-3 mb-12">
          <button
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className={`px-10 py-4 rounded-lg shadow-xl text-white font-bold text-lg transition-all ${
              isAnalyzing
                ? 'bg-gray-400 cursor-wait animate-pulse'
                : canAnalyze
                  ? 'bg-orange-500 hover:bg-orange-600 active:scale-95'
                  : 'bg-gray-300 cursor-not-allowed'
            }`}
          >
            {isAnalyzing ? '⚙️  Auditing…' : '📊 Generate Auditor Table'}
          </button>

          {isAnalyzing && stage && (
            <p className="text-sm text-gray-500 animate-pulse">{stage}</p>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-8 bg-red-50 border border-red-200 text-red-700 rounded-xl px-6 py-4">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Results */}
        {analysisResult && (
          <div className="animate-in fade-in duration-700 space-y-8">

            {/* Stats strip + Download button */}
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex gap-6 flex-wrap">
                <StatBadge
                  label="Parameters"
                  value={analysisResult.rows?.length ?? 0}
                  color="orange"
                />
                <StatBadge
                  label="Documents"
                  value={(analysisResult.columns?.length ?? 2) - 2}
                  color="blue"
                />
                <StatBadge
                  label="Columns"
                  value={analysisResult.columns?.length ?? 0}
                  color="green"
                />
              </div>

              {/* ── Download PDF button ── */}
              <button
                onClick={handleDownloadPDF}
                className="flex items-center gap-2 px-6 py-3 rounded-lg bg-gray-800 hover:bg-gray-900 active:scale-95 text-white font-semibold shadow-lg transition-all"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                Download Report PDF
              </button>
            </div>

            {/* Comparison table */}
            <ComparisonTable data={analysisResult} />

            {/* Conclusion */}
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100">
              <h3 className="text-xl font-bold text-gray-800 mb-4">
                🔍 Auditor Conclusion
              </h3>
              <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                {analysisResult.conclusion}
              </p>
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

// ── Small helper component ─────────────────────────────────────────────
function StatBadge({ label, value, color }) {
  const colors = {
    orange: 'bg-orange-50 border-orange-200 text-orange-700',
    blue:   'bg-blue-50  border-blue-200  text-blue-700',
    green:  'bg-green-50 border-green-200 text-green-700',
  };
  return (
    <div className={`border rounded-lg px-5 py-3 ${colors[color]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium uppercase tracking-wide">{label}</p>
    </div>
  );
}