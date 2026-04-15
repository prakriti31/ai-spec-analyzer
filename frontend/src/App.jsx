import React, { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import DeviceSection from './components/DeviceSection';

const MAX_FILES = 10;

// ── File → Base64 helper ───────────────────────────────────────────────
const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload  = () =>
      resolve({ name: file.name, content: reader.result.split(',')[1] });
    reader.onerror = (err) => reject(err);
  });

export default function App() {
  const [specsFiles,  setSpecsFiles]  = useState([]);
  const [offersFiles, setOffersFiles] = useState([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result,      setResult]      = useState(null);   // analysisResult.data
  const [error,       setError]       = useState(null);
  const [stage,       setStage]       = useState('');

  // ── Analyze handler ──────────────────────────────────────────────────
  const handleAnalyze = async () => {
    if (specsFiles.length === 0) {
      setError('Please upload at least one device specification file.');
      return;
    }
    if (offersFiles.length === 0) {
      setError('Please upload at least one vendor offer file.');
      return;
    }

    setIsAnalyzing(true);
    setResult(null);
    setError(null);
    setStage('Encoding files…');

    try {
      const specsData  = await Promise.all(specsFiles.map(fileToBase64));
      const offersData = await Promise.all(offersFiles.map(fileToBase64));

      setStage(
        `Analyzing ${specsFiles.length} device(s) against ` +
        `${offersFiles.length} vendor offer(s)…`
      );

      const response = await fetch('http://localhost:8000/api/analyze-multi', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ specs: specsData, offers: offersData }),
      });

      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(detail?.detail || `HTTP ${response.status}`);
      }

      setStage('Building comparison tables…');
      const json = await response.json();

      if (json.status === 'success') {
        setResult(json.data);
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

  // ── PDF export ───────────────────────────────────────────────────────
  const handleDownloadPDF = () => {
    if (!result) return;

    const { devices = [], overall_conclusion = '', offer_files = [] } = result;
    const now = new Date().toLocaleString();

    const doc  = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    const addBanner = (title) => {
      doc.setFillColor(30, 30, 30);
      doc.rect(0, 0, pageW, 22, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text(title, 14, 14);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(`Generated: ${now}`, pageW - 14, 14, { align: 'right' });
    };

    let firstPage = true;

    devices.forEach((device) => {
      if (!firstPage) doc.addPage();
      addBanner(`AI Spec Analyzer — ${device.device_name}`);
      firstPage = false;

      let y = 30;

      // Compliance scores line
      const scores = device.compliance_scores || {};
      const scoresStr = Object.entries(scores)
        .map(([v, s]) => `${v}: ${s}%`)
        .join('   |   ');

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 40);
      doc.text('Vendor Compliance Scores:', 14, y);
      doc.setFont('helvetica', 'normal');
      y += 6;
      doc.text(scoresStr || '—', 14, y);
      y += 8;

      // Recommended vendor badge
      if (device.recommended_vendor) {
        doc.setTextColor(30, 130, 60);
        doc.setFont('helvetica', 'bold');
        doc.text(`⭐ Recommended: ${device.recommended_vendor}`, 14, y);
        doc.setTextColor(40, 40, 40);
        y += 7;
      }

      // Comparison table
      const { columns, rows } = device;
      const deviceOfferFiles = offer_files; // vendor filename list

      // Strip emoji from Notes (jsPDF Helvetica can't render Unicode emoji)
      const stripEmoji = (text) =>
        String(text)
          .replace(/✅\s?/g, '')
          .replace(/❌\s?/g, '')
          .replace(/⚠️\s?/g, '')
          .replace(/ℹ️\s?/g, '');

      // For vendor columns: embed [STATUS] in the cell text for PDF readability
      const tableBody = rows.map(row =>
        columns.map(col => {
          const val = row[col] ?? '—';
          if (deviceOfferFiles.includes(col)) {
            const status = row[`${col}_status`];
            if (status) return `${val}\n[${status}]`;
          }
          if (col === 'Notes') return stripEmoji(val);
          return val;
        })
      );

      // Build per-column styles: Parameter bold, Specification blue, Notes wider
      const colStyles = {
        0: { fontStyle: 'bold', cellWidth: 42 },
        [columns.length - 1]: { cellWidth: 52 },
      };
      columns.forEach((col, idx) => {
        if (col === 'Specification') {
          colStyles[idx] = {
            fillColor: [219, 234, 254],
            textColor: [29, 78, 216],
            fontStyle: 'bold',
            cellWidth: 38,
          };
        }
      });

      autoTable(doc, {
        head:   [columns],
        body:   tableBody,
        startY: y,
        margin: { left: 14, right: 14 },
        styles: {
          fontSize: 6.5, cellPadding: 2.5,
          overflow: 'linebreak', valign: 'middle',
          textColor: [40, 40, 40],
        },
        headStyles: {
          fillColor: [30, 30, 30], textColor: [255, 255, 255],
          fontStyle: 'bold', fontSize: 7,
        },
        columnStyles: colStyles,
        alternateRowStyles: { fillColor: [248, 248, 248] },
        didParseCell(data) {
          const col = columns[data.column.index];
          const t   = String(data.cell.raw || '');

          // Vendor columns: colour by embedded status
          if (deviceOfferFiles.includes(col) && data.section === 'body') {
            if (t.includes('[SATISFIES]')) {
              data.cell.styles.textColor = [22, 101, 52];
            } else if (t.includes('[DOES NOT SATISFY]')) {
              data.cell.styles.textColor = [153, 27, 27];
              data.cell.styles.fontStyle = 'bold';
            } else if (t.includes('[NOT SPECIFIED]')) {
              data.cell.styles.textColor = [107, 114, 128];
            } else if (t.includes('[INFORMATIONAL]')) {
              data.cell.styles.textColor = [29, 78, 216];
            }
          }

          // Notes column colouring — keyword-based (emojis stripped for PDF)
          if (col === 'Notes' && data.section === 'body') {
            if (t.includes('All vendors satisfy')) {
              data.cell.styles.textColor = [22, 101, 52];
            } else if (t.includes('Does not satisfy') || t.includes('DOES NOT SATISFY')) {
              data.cell.styles.textColor = [153, 27, 27];
              data.cell.styles.fontStyle = 'bold';
            } else if (t.includes('Not provided') || t.includes('Not documented') || t.includes('NOT SPECIFIED')) {
              data.cell.styles.textColor = [146, 64, 14];
            } else if (t.includes('No spec requirement') || t.includes('INFORMATIONAL')) {
              data.cell.styles.textColor = [29, 78, 216];
            }
          }
        },
        showHead: 'everyPage',
      });

      let finalY = doc.lastAutoTable.finalY + 8;
      if (finalY > pageH - 38) { doc.addPage(); addBanner('Continued'); finalY = 28; }

      // Conclusion box
      const conclusionLines = doc.splitTextToSize(
        `Conclusion: ${device.conclusion}`, pageW - 30
      );
      const boxH = conclusionLines.length * 5 + 14;
      doc.setDrawColor(255, 107, 0);
      doc.setFillColor(255, 249, 240);
      doc.roundedRect(14, finalY, pageW - 28, boxH, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(180, 70, 0);
      doc.text(`Device Conclusion — ${device.device_name}`, 18, finalY + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(60, 60, 60);
      doc.text(conclusionLines, 18, finalY + 13);
    });

    // Overall conclusion page
    doc.addPage();
    addBanner('AI Spec Analyzer — Overall Procurement Conclusion');
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(40, 40, 40);
    doc.text('Overall Procurement Recommendation', 14, 32);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text(doc.splitTextToSize(overall_conclusion, pageW - 28), 14, 42);

    // Page numbers footer
    const total = doc.internal.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 160);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Devices: ${devices.length}   |   Vendors: ${offer_files.length}   |   Page ${i} of ${total}`,
        pageW / 2, pageH - 6, { align: 'center' },
      );
    }

    doc.save(`audit-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // ── Derived stats ────────────────────────────────────────────────────
  const totalParams = result?.devices?.reduce(
    (s, d) => s + (d.rows?.length ?? 0), 0
  ) ?? 0;
  const totalMismatches = result?.devices?.reduce(
    (s, d) => s + (d.rows?.filter(r => (r.Notes || '').startsWith('❌')).length ?? 0),
    0
  ) ?? 0;

  const canAnalyze =
    specsFiles.length > 0 && offersFiles.length > 0 && !isAnalyzing;

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow p-8 max-w-7xl mx-auto w-full">

        {/* Upload panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <FileUploader
            title="Device Specifications"
            subtitle="Upload one file per device"
            accept=".csv,.pdf,.docx,.txt,.xlsx"
            maxFiles={MAX_FILES}
            files={specsFiles}
            setFiles={setSpecsFiles}
          />
          <FileUploader
            title="Vendor Offers"
            subtitle="Upload one file per vendor"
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
            className={`px-10 py-4 rounded-lg shadow-xl text-white font-bold text-lg
              transition-all ${
                isAnalyzing
                  ? 'bg-gray-400 cursor-wait animate-pulse'
                  : canAnalyze
                    ? 'bg-orange-500 hover:bg-orange-600 active:scale-95'
                    : 'bg-gray-300 cursor-not-allowed'
              }`}
          >
            {isAnalyzing ? '⚙️  Analyzing…' : '📊 Generate Comparison Tables'}
          </button>

          {isAnalyzing && stage && (
            <p className="text-sm text-gray-500 animate-pulse">{stage}</p>
          )}
          {!canAnalyze && !isAnalyzing && (
            <p className="text-xs text-gray-400">
              Upload at least one spec file and one vendor offer to proceed
            </p>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-8 bg-red-50 border border-red-200 text-red-700
            rounded-xl px-6 py-4">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-8 animate-in fade-in duration-700">

            {/* Stats row + PDF button */}
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex gap-4 flex-wrap">
                <StatBadge label="Devices"          value={result.devices?.length ?? 0}       color="blue"   />
                <StatBadge label="Vendors"           value={result.offer_files?.length ?? 0}   color="orange" />
                <StatBadge label="Total Parameters"  value={totalParams}                        color="green"  />
                <StatBadge label="Mismatches"        value={totalMismatches}                    color="red"    />
              </div>

              <button
                onClick={handleDownloadPDF}
                className="flex items-center gap-2 px-6 py-3 rounded-lg bg-gray-800
                  hover:bg-gray-900 active:scale-95 text-white font-semibold
                  shadow-lg transition-all"
              >
                <DownloadIcon />
                Download Full Report PDF
              </button>
            </div>

            {/* One section per device */}
            {result.devices?.map((device, idx) => (
              <DeviceSection key={device.device_name + idx} device={device} index={idx} />
            ))}

            {/* Overall conclusion */}
            <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100">
              <h3 className="text-xl font-bold text-gray-800 mb-4">
                📋 Overall Procurement Conclusion
              </h3>
              <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                {result.overall_conclusion}
              </p>
            </div>

          </div>
        )}

      </main>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────

function StatBadge({ label, value, color }) {
  const colors = {
    orange: 'bg-orange-50 border-orange-200 text-orange-700',
    blue:   'bg-blue-50   border-blue-200   text-blue-700',
    green:  'bg-green-50  border-green-200  text-green-700',
    red:    'bg-red-50    border-red-200    text-red-700',
  };
  return (
    <div className={`border rounded-lg px-5 py-3 ${colors[color]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium uppercase tracking-wide">{label}</p>
    </div>
  );
}

function DownloadIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none"
      viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
    </svg>
  );
}