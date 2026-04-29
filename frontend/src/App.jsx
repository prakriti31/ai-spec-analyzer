import React, { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileSearch, Layers, BarChart2, Download, AlertTriangle, CheckCircle, ChevronRight, Sparkles } from 'lucide-react';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import DeviceSection from './components/DeviceSection';
import Chatbox from './components/Chatbox';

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
    const dateShort = new Date().toLocaleDateString('en-GB', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
    const dateISO = new Date().toISOString().slice(0, 10);

    const doc   = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    // ── Palette ─────────────────────────────────────────────────────────
    const P = {
      dark:    [22,  27,  47],
      navy:    [30,  40,  70],
      orange:  [255, 107,  0],
      blue:    [41,  128, 185],
      green:   [39,  174,  96],
      red:     [192,  57,  43],
      yellow:  [230, 160,  20],
      white:   [255, 255, 255],
      offWhite:[248, 249, 252],
      gray:    [120, 130, 150],
      border:  [210, 218, 230],
    };

    // ── Utilities ────────────────────────────────────────────────────────
    const stripEmoji = t =>
      String(t).replace(/✅\s?/g,'').replace(/❌\s?/g,'')
               .replace(/⚠️\s?/g,'').replace(/ℹ️\s?/g,'');

    const shortName = (fname, max = 30) =>
      (fname || '').replace(/\.[^/.]+$/, '').slice(0, max);

    const scoreColor = pct =>
      pct >= 80 ? P.green : pct >= 55 ? P.yellow : P.red;

    const avgVendorScore = vendor => {
      let sum = 0, n = 0;
      devices.forEach(d => {
        const s = d.compliance_scores?.[vendor];
        if (s !== undefined) { sum += s; n++; }
      });
      return n > 0 ? Math.round(sum / n) : 0;
    };

    // ── Draw a filled progress bar ───────────────────────────────────────
    const drawBar = (x, y, w, h, pct, color) => {
      doc.setFillColor(...P.border);
      doc.roundedRect(x, y, w, h, h / 2, h / 2, 'F');
      if (pct > 0) {
        doc.setFillColor(...color);
        doc.roundedRect(x, y, Math.max(w * pct / 100, 3), h, h / 2, h / 2, 'F');
      }
    };

    // ── Running page header (called once per page after addPage) ─────────
    const drawPageHeader = (title, subtitle) => {
      doc.setFillColor(...P.dark);
      doc.rect(0, 0, pageW, 22, 'F');
      doc.setFillColor(...P.orange);
      doc.rect(0, 22, pageW, 2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...P.white);
      doc.text(title, 14, 10);

      if (subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(170, 185, 215);
        doc.text(subtitle, 14, 17);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...P.gray);
      doc.text(dateShort, pageW - 14, 14, { align: 'right' });
    };

    // ── Footer (injected after all pages are known) ──────────────────────
    const drawPageFooter = (pageNum, total) => {
      doc.setFillColor(...P.dark);
      doc.rect(0, pageH - 9, pageW, 9, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...P.gray);
      doc.text(
        `AI Spec Analyzer  •  Vendors: ${offer_files.length}  •  Page ${pageNum} of ${total}`,
        pageW / 2, pageH - 3.5, { align: 'center' },
      );
    };

    // ════════════════════════════════════════════════════════════════════
    // PAGE 1 — COVER
    // ════════════════════════════════════════════════════════════════════
    doc.setFillColor(...P.dark);
    doc.rect(0, 0, pageW, pageH, 'F');

    // top & bottom accent bars
    doc.setFillColor(...P.orange);
    doc.rect(0, 0, pageW, 4, 'F');
    doc.rect(0, pageH - 4, pageW, 4, 'F');

    // central card
    const cX = pageW * 0.12, cY = 20;
    const cW = pageW * 0.76, cH = pageH - 40;
    doc.setFillColor(30, 36, 60);
    doc.roundedRect(cX, cY, cW, cH, 5, 5, 'F');

    // orange left accent stripe on card
    doc.setFillColor(...P.orange);
    doc.rect(cX, cY, 5, cH, 'F');

    // title
    doc.setTextColor(...P.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.text('VENDOR COMPLIANCE', cX + cW / 2, cY + 34, { align: 'center' });
    doc.text('AUDIT REPORT',      cX + cW / 2, cY + 48, { align: 'center' });

    // orange divider line
    doc.setDrawColor(...P.orange);
    doc.setLineWidth(0.7);
    doc.line(cX + cW * 0.22, cY + 58, cX + cW * 0.78, cY + 58);

    // subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(160, 175, 210);
    doc.text('AI-Powered Technical Specification Analysis', cX + cW / 2, cY + 68, { align: 'center' });

    // stat chips row
    const totalParams  = devices.reduce((s, d) => s + (d.rows?.length ?? 0), 0);
    const totalMM = devices.reduce(
      (s, d) => s + (d.rows?.filter(r => (r.Notes || '').includes('Does not satisfy') || (r.Notes || '').includes('DOES NOT SATISFY')).length ?? 0), 0
    );
    const chipData = [
      { label: 'Vendors',    value: offer_files.length, bg: [40, 55, 95],  fg: [120, 175, 255] },
      { label: 'Parameters', value: totalParams,         bg: [20, 58, 38],  fg: [80,  210, 130] },
      { label: 'Mismatches', value: totalMM,             bg: [60, 25, 25],  fg: [255, 100, 100] },
    ];
    const chipW = cW * 0.20, chipH = 36;
    const chipTotalW = chipW * chipData.length + 14 * (chipData.length - 1);
    const chipStartX = cX + (cW - chipTotalW) / 2;
    const chipY = cY + 82;

    chipData.forEach((chip, ci) => {
      const cx = chipStartX + ci * (chipW + 14);
      doc.setFillColor(...chip.bg);
      doc.roundedRect(cx, chipY, chipW, chipH, 3, 3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(...chip.fg);
      doc.text(String(chip.value), cx + chipW / 2, chipY + chipH * 0.52, { align: 'center', baseline: 'middle' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...P.gray);
      doc.text(chip.label.toUpperCase(), cx + chipW / 2, chipY + chipH - 4, { align: 'center' });
    });

    // vendor list
    const vListY = chipY + chipH + 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...P.orange);
    doc.text('VENDORS EVALUATED', cX + cW / 2, vListY, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 195, 225);
    const vendorLine = offer_files.map(f => shortName(f)).join('   •   ');
    const vendorLines = doc.splitTextToSize(vendorLine, cW - 40);
    doc.text(vendorLines, cX + cW / 2, vListY + 8, { align: 'center' });

    // generated date at bottom of card
    doc.setFontSize(7.5);
    doc.setTextColor(...P.gray);
    doc.text(`Generated ${dateShort}`, cX + cW / 2, cY + cH - 8, { align: 'center' });

    // ════════════════════════════════════════════════════════════════════
    // PAGE 2 — EXECUTIVE SUMMARY
    // ════════════════════════════════════════════════════════════════════
    doc.addPage();
    drawPageHeader('Executive Summary', 'Vendor compliance overview across all devices');

    let sy = 30;

    // Section heading
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...P.dark);
    doc.text('Average Compliance Score per Vendor', 14, sy);
    sy += 6;

    // Vendor score bars
    const barAreaW = pageW - 28;
    offer_files.forEach((vendor, vi) => {
      const avg = avgVendorScore(vendor);
      const sc  = scoreColor(avg);
      const rowH = 14;
      const rowY = sy + vi * rowH;

      doc.setFillColor(vi % 2 === 0 ? 250 : 244, 248, 255);
      doc.rect(14, rowY - 3, barAreaW, rowH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...P.dark);
      doc.text(shortName(vendor, 38), 17, rowY + 4.5);

      const labelW = 85;
      const trackX = 14 + labelW, trackW = barAreaW - labelW - 28;
      drawBar(trackX, rowY, trackW, 7, avg, sc);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...sc);
      doc.text(`${avg}%`, trackX + trackW + 5, rowY + 5.5);
    });

    sy += offer_files.length * 14 + 12;

    // Per-device recommendation table
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...P.dark);
    doc.text('Per-Device Recommendations', 14, sy);
    sy += 4;

    autoTable(doc, {
      head: [['Specification / Device', 'Recommended Vendor', 'Score', 'Parameters Compared']],
      body: devices.map(d => [
        shortName(d.device_name, 60),
        shortName(d.recommended_vendor || '—', 40),
        d.compliance_scores?.[d.recommended_vendor] !== undefined
          ? `${d.compliance_scores[d.recommended_vendor]}%`
          : '—',
        d.rows?.length ?? 0,
      ]),
      startY: sy,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8, cellPadding: 3.5, textColor: [30, 35, 55] },
      headStyles: {
        fillColor: [...P.dark], textColor: [...P.white],
        fontStyle: 'bold', fontSize: 8, cellPadding: 4,
      },
      columnStyles: {
        0: { fontStyle: 'bold' },
        1: { textColor: [...P.green], fontStyle: 'bold' },
        2: { halign: 'center', fontStyle: 'bold' },
        3: { halign: 'center' },
      },
      alternateRowStyles: { fillColor: [245, 248, 255] },
    });

    // ════════════════════════════════════════════════════════════════════
    // PER-DEVICE PAGES
    // ════════════════════════════════════════════════════════════════════
    devices.forEach((device) => {
      doc.addPage();

      const specLabel = shortName(device.device_name, 55);
      drawPageHeader(
        `Analysis: ${specLabel}`,
        'Parameter-by-parameter specification compliance',
      );

      let dy = 30;

      // ── Score cards ──────────────────────────────────────────────────
      const offerCols = (device.columns || []).filter(
        c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification',
      );

      if (offerCols.length > 0) {
        const maxCards = Math.min(offerCols.length, 10);
        const scW = Math.min(
          Math.floor((pageW - 28 - (maxCards - 1) * 5) / maxCards), 68,
        );
        const scH = 30;

        offerCols.forEach((vendor, vi) => {
          const score = device.compliance_scores?.[vendor] ?? 0;
          const isRec = vendor === device.recommended_vendor;
          const sc    = scoreColor(score);
          const bgRGB = score >= 80 ? [230, 248, 237]
                      : score >= 55 ? [255, 248, 225]
                                    : [252, 232, 230];
          const cx = 14 + vi * (scW + 5);

          doc.setFillColor(...bgRGB);
          doc.roundedRect(cx, dy, scW, scH, 2, 2, 'F');

          if (isRec) {
            doc.setFillColor(...P.green);
            doc.roundedRect(cx, dy, scW, 3.5, 2, 2, 'F');
            doc.rect(cx, dy + 1.5, scW, 2, 'F');
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(14);
          doc.setTextColor(...sc);
          doc.text(`${score}%`, cx + scW / 2, dy + (isRec ? 14 : 11), { align: 'center' });

          drawBar(cx + 4, dy + (isRec ? 18 : 15), scW - 8, 3, score, sc);

          doc.setFont('helvetica', isRec ? 'bold' : 'normal');
          doc.setFontSize(5.5);
          doc.setTextColor(...P.dark);
          doc.text(shortName(vendor, 22), cx + scW / 2, dy + scH - 4, { align: 'center' });

          if (isRec) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5);
            doc.setTextColor(...P.white);
            doc.text('RECOMMENDED', cx + scW / 2, dy + 2.8, { align: 'center' });
          }
        });
        dy += scH + 7;
      }

      // ── Comparison table ─────────────────────────────────────────────
      const { columns = [], rows = [] } = device;

      const tableBody = rows.map(row =>
        columns.map(col => {
          const val = row[col] ?? '—';
          if (offerCols.includes(col)) {
            const status = row[`${col}_status`];
            const fit    = row[`${col}_range_fit`];
            let cell = val;
            if (status) cell += `\n[${status}]`;
            if (fit !== undefined) cell += `\n[Range: ${fit}%]`;
            return cell;
          }
          if (col === 'Notes') return stripEmoji(val);
          return val;
        }),
      );

      // Calculate column widths dynamically
      const usableW = pageW - 28;
      const fixW = { Parameter: 44, Specification: 40, Notes: 54 };
      const nVendors = Math.max(offerCols.length, 1);
      const vendorColW = Math.max(
        Math.floor(
          (usableW - fixW.Parameter - fixW.Specification - fixW.Notes) / nVendors,
        ), 32,
      );

      const colStyles = {};
      columns.forEach((col, idx) => {
        if (col === 'Parameter') {
          colStyles[idx] = { cellWidth: fixW.Parameter, fontStyle: 'bold' };
        } else if (col === 'Specification') {
          colStyles[idx] = {
            cellWidth: fixW.Specification,
            fillColor: [232, 242, 255],
            textColor: [29, 78, 216],
            fontStyle: 'bold',
          };
        } else if (col === 'Notes') {
          colStyles[idx] = { cellWidth: fixW.Notes };
        } else if (offerCols.includes(col)) {
          colStyles[idx] = { cellWidth: vendorColW };
        }
      });

      autoTable(doc, {
        head: [columns],
        body: tableBody,
        startY: dy,
        margin: { left: 14, right: 14 },
        styles: {
          fontSize: 6.5, cellPadding: 2.5,
          overflow: 'linebreak', valign: 'top',
          textColor: [30, 35, 55],
          lineColor: [...P.border], lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [...P.dark], textColor: [...P.white],
          fontStyle: 'bold', fontSize: 7, cellPadding: 3,
        },
        columnStyles: colStyles,
        alternateRowStyles: { fillColor: [248, 250, 255] },
        didParseCell(data) {
          const col = columns[data.column.index];
          const t   = String(data.cell.raw || '');
          if (offerCols.includes(col) && data.section === 'body') {
            if      (t.includes('[SATISFIES]'))         { data.cell.styles.textColor = [22, 101, 52]; }
            else if (t.includes('[DOES NOT SATISFY]'))  { data.cell.styles.textColor = [153, 27, 27]; data.cell.styles.fontStyle = 'bold'; }
            else if (t.includes('[NOT SPECIFIED]'))      { data.cell.styles.textColor = [107, 114, 128]; }
            else if (t.includes('[INFORMATIONAL]'))      { data.cell.styles.textColor = [29, 78, 216]; }
          }
          if (col === 'Notes' && data.section === 'body') {
            if      (t.includes('All vendors satisfy'))                                           { data.cell.styles.textColor = [22, 101, 52]; }
            else if (t.includes('Does not satisfy') || t.includes('DOES NOT SATISFY'))           { data.cell.styles.textColor = [153, 27, 27]; data.cell.styles.fontStyle = 'bold'; }
            else if (t.includes('Not provided') || t.includes('NOT SPECIFIED'))                  { data.cell.styles.textColor = [146, 64, 14]; }
            else if (t.includes('No spec requirement') || t.includes('INFORMATIONAL'))           { data.cell.styles.textColor = [29, 78, 216]; }
          }
        },
        showHead: 'everyPage',
        didDrawPage() {
          drawPageHeader(`Analysis: ${specLabel}`, 'continued');
        },
      });

      let finalY = doc.lastAutoTable.finalY + 10;
      if (finalY > pageH - 52) {
        doc.addPage();
        drawPageHeader(`Analysis: ${specLabel}`, 'conclusion');
        finalY = 30;
      }

      // ── Conclusion box ───────────────────────────────────────────────
      const concLines = doc.splitTextToSize(device.conclusion || '', pageW - 52);
      const concBoxH  = concLines.length * 5.2 + 20;

      doc.setFillColor(255, 246, 235);
      doc.roundedRect(14, finalY, pageW - 28, concBoxH, 3, 3, 'F');
      doc.setFillColor(...P.orange);
      doc.rect(14, finalY, 4, concBoxH, 'F');
      doc.setFillColor(...P.orange);
      doc.rect(14, finalY, pageW - 28, 0.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...P.orange);
      doc.text('ANALYSIS CONCLUSION', 22, finalY + 7);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(55, 45, 30);
      doc.text(concLines, 22, finalY + 14);

      if (device.recommended_vendor) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...P.green);
        doc.text(
          `Recommended: ${shortName(device.recommended_vendor, 40)}`,
          22, finalY + concBoxH - 5,
        );
      }
    });

    // ════════════════════════════════════════════════════════════════════
    // FINAL PAGE — OVERALL RECOMMENDATION
    // ════════════════════════════════════════════════════════════════════
    doc.addPage();
    drawPageHeader(
      'Overall Procurement Recommendation',
      'Strategic vendor selection summary',
    );

    let oy = 30;

    // Overall conclusion block
    const overallLines = doc.splitTextToSize(overall_conclusion, pageW - 50);
    const overallBoxH  = overallLines.length * 5.5 + 22;

    doc.setFillColor(232, 243, 255);
    doc.roundedRect(14, oy, pageW - 28, overallBoxH, 3, 3, 'F');
    doc.setFillColor(...P.blue);
    doc.rect(14, oy, 5, overallBoxH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...P.blue);
    doc.text('OVERALL RECOMMENDATION', 24, oy + 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 45, 80);
    doc.text(overallLines, 24, oy + 16);

    oy += overallBoxH + 14;

    // Final score bars for all vendors
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...P.dark);
    doc.text('Final Vendor Compliance Scores', 14, oy);
    oy += 6;

    const finalBarW = pageW - 28;
    offer_files.forEach((vendor, vi) => {
      const avg = avgVendorScore(vendor);
      const sc  = scoreColor(avg);
      const rowH = 15;
      const rowY = oy + vi * rowH;

      doc.setFillColor(vi % 2 === 0 ? 248 : 242, 249, 255);
      doc.rect(14, rowY - 3.5, finalBarW, rowH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...P.dark);
      doc.text(shortName(vendor, 45), 17, rowY + 4);

      const lW = 90, tX = 14 + lW, tW = finalBarW - lW - 28;
      drawBar(tX, rowY, tW, 8, avg, sc);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...sc);
      doc.text(`${avg}%`, tX + tW + 6, rowY + 5.5);
    });

    // ── Stamp footers on all pages ───────────────────────────────────────
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 2; i <= totalPages; i++) {   // skip cover (page 1)
      doc.setPage(i);
      drawPageFooter(i, totalPages);
    }

    doc.save(`audit-report-${dateISO}.pdf`);
  };

  // ── Derived stats ────────────────────────────────────────────────────
  const totalParams = result?.devices?.reduce(
    (s, d) => s + (d.rows?.length ?? 0), 0
  ) ?? 0;
  const totalMismatches = result?.devices?.reduce(
    (s, d) => s + (d.rows?.filter(r =>
      (r.Notes || '').includes('Does not satisfy') ||
      (r.Notes || '').includes('DOES NOT SATISFY')
    ).length ?? 0), 0
  ) ?? 0;

  const step1Done = specsFiles.length > 0;
  const step2Done = offersFiles.length > 0;
  const canAnalyze = step1Done && step2Done && !isAnalyzing;

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--page-bg)' }}>
      <Navbar />

      <main className="flex-grow w-full max-w-screen-xl mx-auto px-6 py-10">

        {/* ── Page heading ── */}
        {!result && (
          <div className="mb-8 animate-fade-up">
            <h1 className="text-2xl font-bold text-slate-800 leading-tight">
              Vendor Compliance Analysis
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Upload your specification and vendor offers to generate a detailed compliance report.
            </p>
          </div>
        )}

        {/* ── Workflow steps ── */}
        <div className="flex items-center gap-2 mb-6">
          <WorkflowStep number={1} label="Upload Specification" done={step1Done} active={!step1Done} />
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          <WorkflowStep number={2} label="Add Vendor Offers"    done={step2Done} active={step1Done && !step2Done} />
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          <WorkflowStep number={3} label="Generate Report"      done={!!result}  active={canAnalyze} />
        </div>

        {/* ── Upload panels ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
          <FileUploader
            title="Specification Documents"
            subtitle="Upload 1–5 specification files (one per device)"
            accent="blue"
            maxFiles={5}
            files={specsFiles}
            setFiles={setSpecsFiles}
          />
          <FileUploader
            title="Vendor Offers"
            subtitle="Upload one file per vendor (up to 10)"
            accent="orange"
            maxFiles={MAX_FILES}
            files={offersFiles}
            setFiles={setOffersFiles}
          />
        </div>

        {/* ── Analyze button ── */}
        <div className="flex flex-col items-center gap-3 mb-10">
          <button
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className={`group relative flex items-center gap-3 px-10 py-3.5
              rounded-xl font-bold text-[15px] transition-all duration-200
              ${isAnalyzing
                ? 'bg-slate-400 cursor-wait text-white'
                : canAnalyze
                  ? 'bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-xl shadow-orange-500/30 hover:shadow-orange-500/40 active:scale-95 animate-pulse-ring'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
          >
            {isAnalyzing ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-white/40
                  border-t-white rounded-full animate-spin" />
                Analyzing…
              </>
            ) : (
              <>
                <BarChart2 className="w-5 h-5" />
                Generate Compliance Report
              </>
            )}
          </button>

          {isAnalyzing && stage && (
            <p className="text-[13px] text-slate-500 animate-pulse">{stage}</p>
          )}
          {!canAnalyze && !isAnalyzing && (
            <p className="text-[12px] text-slate-400">
              {!step1Done
                ? 'Upload a specification file to begin'
                : 'Add at least one vendor offer to proceed'}
            </p>
          )}
        </div>

        {/* ── Error banner ── */}
        {error && (
          <div className="mb-8 flex items-start gap-3 bg-red-50 border border-red-200
            text-red-700 rounded-xl px-5 py-4 animate-fade-up">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
            <div>
              <p className="font-semibold text-[13px]">Analysis failed</p>
              <p className="text-[12px] mt-0.5 text-red-600">{error}</p>
            </div>
          </div>
        )}

        {/* ── Results ── */}
        {result && (
          <div className="space-y-6 animate-fade-up">

            {/* Results header */}
            <div className="flex items-center justify-between flex-wrap gap-4
              bg-white rounded-2xl border border-slate-200/80 shadow-sm px-6 py-5">

              {/* Stats */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 text-[11px] font-bold
                  text-emerald-600 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Analysis Complete
                </div>
                <StatPill icon={<Layers className="w-3.5 h-3.5" />}
                  label="Vendors"    value={result.offer_files?.length ?? 0} color="blue"   />
                <StatPill icon={<FileSearch className="w-3.5 h-3.5" />}
                  label="Parameters" value={totalParams}                      color="green"  />
                <StatPill icon={<AlertTriangle className="w-3.5 h-3.5" />}
                  label="Mismatches" value={totalMismatches}                  color="red"    />
              </div>

              {/* Download button */}
              <button
                onClick={handleDownloadPDF}
                className="flex items-center gap-2.5 px-5 py-2.5 rounded-xl
                  bg-[#0D1117] hover:bg-slate-800 active:scale-95 text-white
                  font-semibold text-[13px] shadow-lg transition-all"
              >
                <Download className="w-4 h-4" />
                Download PDF Report
              </button>
            </div>

            {/* Device sections */}
            {result.devices?.map((device, idx) => (
              <DeviceSection key={device.device_name + idx} device={device} index={idx} />
            ))}

            {/* Overall conclusion */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-slate-800 to-slate-900 px-6 py-4
                flex items-center gap-3">
                <Sparkles className="w-4 h-4 text-orange-400" />
                <h3 className="text-white font-bold text-[15px]">
                  Overall Procurement Recommendation
                </h3>
              </div>
              <div className="px-6 py-5">
                <p className="text-slate-600 leading-relaxed text-sm whitespace-pre-wrap">
                  {result.overall_conclusion}
                </p>
              </div>
            </div>

            {/* AI Q&A */}
            <Chatbox analysisResult={result} />

          </div>
        )}

      </main>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────

function WorkflowStep({ number, label, done, active }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px]
      font-semibold transition-all border
      ${done
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : active
          ? 'bg-orange-50 text-orange-700 border-orange-200'
          : 'bg-white text-slate-400 border-slate-200'
      }`}>
      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px]
        font-bold shrink-0
        ${done ? 'bg-emerald-500 text-white' : active ? 'bg-orange-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
        {done ? '✓' : number}
      </span>
      {label}
    </div>
  );
}

function StatPill({ icon, label, value, color }) {
  const cls = {
    blue:  'bg-blue-50   text-blue-700   border-blue-200',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    red:   'bg-red-50    text-red-700    border-red-200',
  };
  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border
      text-[12px] font-semibold ${cls[color]}`}>
      {icon}
      <span className="font-bold">{value}</span>
      <span className="font-medium opacity-70">{label}</span>
    </div>
  );
}