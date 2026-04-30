import React, { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { FileSearch, Layers, BarChart2, Download, AlertTriangle, CheckCircle, ChevronRight, Sparkles, RefreshCw, FileSpreadsheet } from 'lucide-react';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import DeviceSection from './components/DeviceSection';
import VendorRadarChart from './components/VendorRadarChart';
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
  const [specsFiles,   setSpecsFiles]   = useState([]);
  const [offersFiles,  setOffersFiles]  = useState([]);
  const [isAnalyzing,  setIsAnalyzing]  = useState(false);
  const [result,       setResult]       = useState(null);   // analysisResult.data
  const [error,        setError]        = useState(null);
  const [stage,        setStage]        = useState('');
  const [lastPayload,  setLastPayload]  = useState(null);   // stored encoded files for re-run

  // ── Core fetch helper shared by both analyze and re-analyze ──────────
  const runAnalysis = async (payload, deviceCount, offerCount) => {
    setIsAnalyzing(true);
    setResult(null);
    setError(null);
    setStage(`Analyzing ${deviceCount} device(s) against ${offerCount} vendor offer(s)…`);

    try {
      const response = await fetch('http://localhost:8000/api/analyze-multi', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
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

    setStage('Encoding files…');
    const specsData  = await Promise.all(specsFiles.map(fileToBase64));
    const offersData = await Promise.all(offersFiles.map(fileToBase64));
    const payload    = { specs: specsData, offers: offersData };
    setLastPayload(payload);

    await runAnalysis(payload, specsFiles.length, offersFiles.length);
  };

  // ── Re-analyse handler (reuse stored encoded files) ──────────────────
  const handleReanalyze = async () => {
    if (!lastPayload) return;
    await runAnalysis(
      lastPayload,
      lastPayload.specs.length,
      lastPayload.offers.length,
    );
  };

  // ── Excel template export ────────────────────────────────────────────
  const handleDownloadExcel = () => {
    if (!result) return;

    const { devices = [], offer_files = [] } = result;
    const dateISO = new Date().toISOString().slice(0, 10);
    const wb = XLSX.utils.book_new();

    // Styles (only supported by xlsx-pro; SheetJS CE ignores them gracefully)
    const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '0D1117' } }, alignment: { horizontal: 'center' } };
    const specStyle   = { font: { bold: true, color: { rgb: '1D4ED8' } }, fill: { fgColor: { rgb: 'DBEAFE' } } };
    const fillStyle   = { fill: { fgColor: { rgb: 'FFFBEB' } }, alignment: { horizontal: 'left' } };

    devices.forEach((device, di) => {
      const offerCols = (device.columns || []).filter(
        c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification',
      );

      // ── Build header row ───────────────────────────────────────────
      const shortVendorName = f => (f || '').replace(/\.[^/.]+$/, '');
      const headers = [
        'Parameter',
        'Specification (from spec doc)',
        ...offerCols.map(v => shortVendorName(v)),
        'Notes',
      ];

      // ── Build data rows ────────────────────────────────────────────
      const dataRows = (device.rows || []).map(row => [
        row['Parameter'] ?? '',
        row['Specification'] ?? '',
        ...offerCols.map(() => ''),   // leave vendor cells empty for manual entry
        '',                            // leave Notes empty
      ]);

      // ── Assemble sheet ─────────────────────────────────────────────
      const sheetData = [headers, ...dataRows];
      const ws = XLSX.utils.aoa_to_sheet(sheetData);

      // Column widths
      const colWidths = [
        { wch: 36 },                               // Parameter
        { wch: 30 },                               // Specification
        ...offerCols.map(() => ({ wch: 24 })),     // vendor columns
        { wch: 40 },                               // Notes
      ];
      ws['!cols'] = colWidths;

      // Freeze the header row and Parameter column
      ws['!freeze'] = { xSplit: 1, ySplit: 1 };

      // Sheet name: device name without extension, max 31 chars (Excel limit)
      const sheetName = device.device_name
        .replace(/\.[^/.]+$/, '')
        .replace(/[\\/:*?[\]]/g, '_')
        .slice(0, 31);

      XLSX.utils.book_append_sheet(wb, ws, sheetName || `Device ${di + 1}`);
    });

    // ── Legend sheet ───────────────────────────────────────────────────
    const legendData = [
      ['Column', 'Instructions'],
      ['Parameter', 'Auto-filled from specification document — do not edit'],
      ['Specification (from spec doc)', 'Auto-filled from specification document — do not edit'],
      ['Vendor columns (yellow)', 'Fill in the vendor\'s offered value for each parameter'],
      ['Notes', 'Optional — add any remarks or clarifications'],
      ['', ''],
      ['Vendors to fill in', offer_files.map(f => f.replace(/\.[^/.]+$/, '')).join(', ')],
      ['Generated', new Date().toLocaleString()],
    ];
    const legendWs = XLSX.utils.aoa_to_sheet(legendData);
    legendWs['!cols'] = [{ wch: 36 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, legendWs, 'Instructions');

    XLSX.writeFile(wb, `compliance-template-${dateISO}.xlsx`);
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
    const ML = 16, MR = 16;
    const contentW = pageW - ML - MR;

    // ── Palette ─────────────────────────────────────────────────────────
    const C = {
      ink:    [15,  23,  42],   // slate-900
      dark:   [30,  41,  59],   // slate-800
      mid:    [71,  85, 105],   // slate-600
      muted:  [148, 163, 184],  // slate-400
      light:  [226, 232, 240],  // slate-200
      bg:     [248, 250, 252],  // slate-50
      white:  [255, 255, 255],
      orange: [234,  88,  12],  // orange-600
      orangeL:[255, 237, 213],  // orange-100
      blue:   [37, 99, 235],    // blue-600
      blueL:  [219, 234, 254],  // blue-100
      green:  [22, 163,  74],   // green-600
      greenL: [220, 252, 231],  // green-100
      red:    [220,  38,  38],  // red-600
      redL:   [254, 226, 226],  // red-100
      amber:  [180, 112,   0],
      amberL: [254, 243, 199],
    };

    const scoreColor  = p => p >= 80 ? C.green  : p >= 55 ? C.amber  : C.red;
    const scoreBg     = p => p >= 80 ? C.greenL : p >= 55 ? C.amberL : C.redL;

    const strip   = t => String(t)
      .replace(/✅\s?/g,'').replace(/❌\s?/g,'')
      .replace(/⚠️\s?/g,'').replace(/ℹ️\s?/g,'').trim();

    const short   = (f, max = 36) => (f || '').replace(/\.[^/.]+$/, '').slice(0, max);

    const avgScore = vendor => {
      let s = 0, n = 0;
      devices.forEach(d => {
        const v = d.compliance_scores?.[vendor];
        if (v !== undefined) { s += v; n++; }
      });
      return n ? Math.round(s / n) : 0;
    };

    // ── Draw a thin progress bar ─────────────────────────────────────────
    const bar = (x, y, w, h, pct, color) => {
      doc.setFillColor(...C.light);
      doc.roundedRect(x, y, w, h, h / 2, h / 2, 'F');
      if (pct > 0) {
        doc.setFillColor(...color);
        doc.roundedRect(x, y, Math.max(w * pct / 100, 2), h, h / 2, h / 2, 'F');
      }
    };

    // ── Section heading ──────────────────────────────────────────────────
    const sectionHead = (text, y) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...C.mid);
      doc.text(text.toUpperCase(), ML, y);
      doc.setDrawColor(...C.light);
      doc.setLineWidth(0.3);
      doc.line(ML + doc.getTextWidth(text.toUpperCase()) + 3, y - 1.5, ML + contentW, y - 1.5);
      return y + 5;
    };

    // ── Running header ───────────────────────────────────────────────────
    const header = (title, sub = '') => {
      // thin orange top rule
      doc.setFillColor(...C.orange);
      doc.rect(0, 0, pageW, 1.2, 'F');
      // dark band
      doc.setFillColor(...C.ink);
      doc.rect(0, 1.2, pageW, 17, 'F');
      // title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...C.white);
      doc.text(title, ML, 12);
      // subtitle
      if (sub) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...C.muted);
        doc.text(sub, ML, 17);
      }
      // right: date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...C.muted);
      doc.text(dateShort, ML + contentW, 12, { align: 'right' });
    };

    // ── Footer ───────────────────────────────────────────────────────────
    const footer = (n, total) => {
      doc.setDrawColor(...C.light);
      doc.setLineWidth(0.3);
      doc.line(ML, pageH - 8, ML + contentW, pageH - 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...C.muted);
      doc.text('AI Spec Analyzer — Vendor Compliance Audit Report', ML, pageH - 4);
      doc.text(`Page ${n} of ${total}`, ML + contentW, pageH - 4, { align: 'right' });
    };

    // ════════════════════════════════════════════════════════════════════
    // PAGE 1 — COVER
    // ════════════════════════════════════════════════════════════════════
    // Background
    doc.setFillColor(...C.bg);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Left accent panel
    doc.setFillColor(...C.ink);
    doc.rect(0, 0, 52, pageH, 'F');
    doc.setFillColor(...C.orange);
    doc.rect(0, 0, 5, pageH, 'F');

    // Rotated label on left panel
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text('CONFIDENTIAL  —  TECHNICAL AUDIT', 26, pageH - 16, {
      angle: 90, align: 'center',
    });

    // Main content area
    const cx = 62;

    // Report type tag
    doc.setFillColor(...C.orangeL);
    doc.roundedRect(cx, 28, 56, 7, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...C.orange);
    doc.text('VENDOR COMPLIANCE AUDIT', cx + 28, 33, { align: 'center' });

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(28);
    doc.setTextColor(...C.ink);
    doc.text('Technical Specification', cx, 52);
    doc.text('Compliance Report', cx, 67);

    // Divider
    doc.setFillColor(...C.orange);
    doc.rect(cx, 73, 40, 1.5, 'F');

    // Subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...C.mid);
    doc.text('AI-powered parameter-level analysis of vendor offers', cx, 82);
    doc.text('against technical specification requirements.', cx, 90);

    // Stats row
    const totalParams = devices.reduce((s, d) => s + (d.rows?.length ?? 0), 0);
    const totalMismatch = devices.reduce(
      (s, d) => s + (d.rows?.filter(r =>
        (r.Notes || '').toLowerCase().includes('does not satisfy')
      ).length ?? 0), 0
    );
    const statItems = [
      { v: devices.length,        l: 'Specifications' },
      { v: offer_files.length,    l: 'Vendors' },
      { v: totalParams,           l: 'Parameters' },
      { v: totalMismatch,         l: 'Mismatches' },
    ];
    let sx = cx;
    const statBlockW = (pageW - cx - 20) / statItems.length;
    statItems.forEach(st => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(...C.orange);
      doc.text(String(st.v), sx, 116);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C.mid);
      doc.text(st.l, sx, 123);
      sx += statBlockW;
    });

    // Light divider
    doc.setDrawColor(...C.light);
    doc.setLineWidth(0.4);
    doc.line(cx, 129, pageW - 20, 129);

    // Vendor list
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.mid);
    doc.text('VENDORS EVALUATED', cx, 138);
    offer_files.forEach((f, i) => {
      const col  = i % 2 === 0 ? cx : cx + (pageW - cx - 20) / 2;
      const row  = 145 + Math.floor(i / 2) * 8;
      doc.setFillColor(...C.light);
      doc.roundedRect(col, row - 4.5, (pageW - cx - 24) / 2, 6.5, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...C.ink);
      doc.text(short(f, 44), col + 3, row);
    });

    // Generated date
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text(`Generated: ${dateShort}`, cx, pageH - 14);

    // ════════════════════════════════════════════════════════════════════
    // PAGE 2 — EXECUTIVE SUMMARY
    // ════════════════════════════════════════════════════════════════════
    doc.addPage();
    header('Executive Summary', 'Compliance overview — all devices and vendors');
    let y = 26;

    // ── Per-device score matrix ──────────────────────────────────────────
    y = sectionHead('Compliance Score Matrix', y);

    const matrixHead = ['Vendor', ...devices.map(d => short(d.device_name, 28))];
    if (devices.length > 1) matrixHead.push('Average');
    const matrixBody = offer_files.map(vendor => {
      const scores = devices.map(d => d.compliance_scores?.[vendor] ?? 0);
      const avg    = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const row    = [short(vendor, 36), ...scores.map(s => `${s}%`)];
      if (devices.length > 1) row.push(`${avg}%`);
      return row;
    });

    autoTable(doc, {
      head: [matrixHead],
      body: matrixBody,
      startY: y,
      margin: { left: ML, right: MR },
      styles: { fontSize: 8, cellPadding: 3.5, textColor: [...C.dark] },
      headStyles: { fillColor: [...C.ink], textColor: [...C.white], fontStyle: 'bold', fontSize: 7.5, cellPadding: 4 },
      columnStyles: { 0: { fontStyle: 'bold' } },
      alternateRowStyles: { fillColor: [...C.bg] },
      didParseCell(data) {
        if (data.section !== 'body' || data.column.index === 0) return;
        const v = parseInt(String(data.cell.raw));
        if (!isNaN(v)) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = scoreColor(v);
          data.cell.styles.halign    = 'center';
        }
      },
    });
    y = doc.lastAutoTable.finalY + 10;

    // ── Per-device recommendations ───────────────────────────────────────
    y = sectionHead('Device Recommendations', y);

    autoTable(doc, {
      head: [['Device / Specification', 'Recommended Vendor', 'Score', 'Total Parameters', 'Mismatches']],
      body: devices.map(d => {
        const mismatch = (d.rows || []).filter(r =>
          (d.columns || []).filter(c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification')
            .some(v => r[`${v}_status`] === 'DOES NOT SATISFY')
        ).length;
        return [
          short(d.device_name, 50),
          short(d.recommended_vendor || '—', 36),
          d.compliance_scores?.[d.recommended_vendor] !== undefined
            ? `${d.compliance_scores[d.recommended_vendor]}%` : '—',
          d.rows?.length ?? 0,
          mismatch,
        ];
      }),
      startY: y,
      margin: { left: ML, right: MR },
      styles: { fontSize: 8, cellPadding: 3.5, textColor: [...C.dark] },
      headStyles: { fillColor: [...C.ink], textColor: [...C.white], fontStyle: 'bold', fontSize: 7.5, cellPadding: 4 },
      columnStyles: {
        0: { fontStyle: 'bold' },
        1: { textColor: [...C.green], fontStyle: 'bold' },
        2: { halign: 'center', fontStyle: 'bold' },
        3: { halign: 'center' },
        4: { halign: 'center', textColor: [...C.red] },
      },
      alternateRowStyles: { fillColor: [...C.bg] },
    });
    y = doc.lastAutoTable.finalY + 10;

    // ── Overall conclusion ───────────────────────────────────────────────
    if (y + 30 > pageH - 16) { doc.addPage(); header('Executive Summary', 'Overall recommendation'); y = 26; }
    y = sectionHead('Overall Recommendation', y);

    const overallLines = doc.splitTextToSize(strip(overall_conclusion), contentW - 10);
    const overallH     = overallLines.length * 5 + 14;
    doc.setFillColor(...C.blueL);
    doc.roundedRect(ML, y, contentW, overallH, 2, 2, 'F');
    doc.setFillColor(...C.blue);
    doc.rect(ML, y, 3, overallH, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    doc.text(overallLines, ML + 8, y + 8);

    // ════════════════════════════════════════════════════════════════════
    // PER-DEVICE PAGES
    // ════════════════════════════════════════════════════════════════════
    devices.forEach(device => {
      doc.addPage();
      const specLabel = short(device.device_name, 60);
      header(`Analysis: ${specLabel}`, 'Parameter-level compliance — specification vs. vendor offers');
      y = 26;

      const offerCols = (device.columns || []).filter(
        c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification',
      );
      const { columns = [], rows = [] } = device;

      // ── Vendor score summary bar ────────────────────────────────────
      y = sectionHead('Vendor Scores', y);
      const scoreRowH = 10;
      offerCols.forEach((vendor, vi) => {
        const score = device.compliance_scores?.[vendor] ?? 0;
        const isRec = vendor === device.recommended_vendor;
        const sc    = scoreColor(score);
        const ry    = y + vi * scoreRowH;

        if (vi % 2 === 0) { doc.setFillColor(...C.bg); doc.rect(ML, ry - 1.5, contentW, scoreRowH, 'F'); }

        doc.setFont('helvetica', isRec ? 'bold' : 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...C.dark);
        const label = short(vendor, 38) + (isRec ? '  ★' : '');
        doc.text(label, ML + 2, ry + 5);

        const trackX = ML + 100, trackW = contentW - 115;
        bar(trackX, ry + 1.5, trackW, 5, score, sc);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(...sc);
        doc.text(`${score}%`, trackX + trackW + 4, ry + 6);
      });
      y += offerCols.length * scoreRowH + 8;

      // ── Parameter comparison table ──────────────────────────────────
      if (y + 20 > pageH - 16) { doc.addPage(); header(`Analysis: ${specLabel}`, 'Parameter table'); y = 26; }
      y = sectionHead('Parameter Comparison', y);

      const usableW   = contentW;
      const fixW      = { Parameter: 46, Specification: 42, Notes: 52 };
      const nVendors  = Math.max(offerCols.length, 1);
      const vendorColW = Math.max(
        Math.floor((usableW - fixW.Parameter - fixW.Specification - fixW.Notes) / nVendors), 30
      );

      const colStyles = {};
      columns.forEach((col, idx) => {
        if (col === 'Parameter') {
          colStyles[idx] = { cellWidth: fixW.Parameter, fontStyle: 'bold', textColor: [...C.ink] };
        } else if (col === 'Specification') {
          colStyles[idx] = { cellWidth: fixW.Specification, fillColor: [...C.blueL], textColor: [...C.blue], fontStyle: 'bold' };
        } else if (col === 'Notes') {
          colStyles[idx] = { cellWidth: fixW.Notes };
        } else if (offerCols.includes(col)) {
          colStyles[idx] = { cellWidth: vendorColW };
        }
      });

      const tableBody = rows.map(row =>
        columns.map(col => {
          const val = row[col] ?? '—';
          if (offerCols.includes(col)) {
            const status = row[`${col}_status`];
            const fit    = row[`${col}_range_fit`];
            let cell = val;
            if (status) cell += `\n[${status}]`;
            if (fit !== undefined) cell += `  (${fit}%)`;
            return cell;
          }
          if (col === 'Notes') return strip(val);
          return val;
        })
      );

      autoTable(doc, {
        head:     [columns.map(c => offerCols.includes(c) ? short(c, 22) : c)],
        body:     tableBody,
        startY:   y,
        margin:   { left: ML, right: MR },
        styles:   {
          fontSize: 6.5, cellPadding: 2.5,
          overflow: 'linebreak', valign: 'top',
          textColor: [...C.dark],
          lineColor: [...C.light], lineWidth: 0.15,
        },
        headStyles: {
          fillColor: [...C.ink], textColor: [...C.white],
          fontStyle: 'bold', fontSize: 7, cellPadding: 3,
        },
        columnStyles: colStyles,
        alternateRowStyles: { fillColor: [...C.bg] },
        didParseCell(data) {
          const col = columns[data.column.index];
          const t   = String(data.cell.raw || '');
          if (offerCols.includes(col) && data.section === 'body') {
            if      (t.includes('[SATISFIES]'))        { data.cell.styles.textColor = [...C.green]; }
            else if (t.includes('[DOES NOT SATISFY]')) { data.cell.styles.textColor = [...C.red];  data.cell.styles.fontStyle = 'bold'; }
            else if (t.includes('[NOT SPECIFIED]'))     { data.cell.styles.textColor = [...C.muted]; }
            else if (t.includes('[INFORMATIONAL]'))     { data.cell.styles.textColor = [...C.blue]; }
          }
          if (col === 'Notes' && data.section === 'body') {
            if      (t.includes('All vendors satisfy'))  { data.cell.styles.textColor = [...C.green]; }
            else if (t.includes('does not satisfy') || t.includes('DOES NOT SATISFY'))
                                                         { data.cell.styles.textColor = [...C.red]; data.cell.styles.fontStyle = 'bold'; }
            else if (t.includes('Not provided') || t.includes('NOT SPECIFIED'))
                                                         { data.cell.styles.textColor = [...C.amber]; }
            else if (t.includes('No spec requirement'))  { data.cell.styles.textColor = [...C.blue]; }
          }
        },
        showHead: 'everyPage',
        didDrawPage() { header(`Analysis: ${specLabel}`, 'continued'); },
      });

      y = doc.lastAutoTable.finalY + 10;

      // ── Pros / Cons table ───────────────────────────────────────────
      const hasProscons = offerCols.some(v => device.pros?.[v]?.length || device.cons?.[v]?.length);
      if (hasProscons) {
        if (y + 30 > pageH - 16) { doc.addPage(); header(`Analysis: ${specLabel}`, 'vendor analysis'); y = 26; }
        y = sectionHead('Vendor Analysis — Strengths & Discrepancies', y);

        const pcHead = ['Vendor', 'Compliant Parameters', 'Discrepancies'];
        const pcBody = offerCols.map(vendor => [
          short(vendor, 36),
          (device.pros?.[vendor] || []).join('\n') || '—',
          (device.cons?.[vendor] || []).join('\n') || '—',
        ]);

        autoTable(doc, {
          head: [pcHead],
          body: pcBody,
          startY: y,
          margin: { left: ML, right: MR },
          styles: { fontSize: 7, cellPadding: 3, overflow: 'linebreak', valign: 'top', textColor: [...C.dark], lineColor: [...C.light], lineWidth: 0.15 },
          headStyles: { fillColor: [...C.ink], textColor: [...C.white], fontStyle: 'bold', fontSize: 7.5, cellPadding: 3.5 },
          columnStyles: {
            0: { cellWidth: 55, fontStyle: 'bold' },
            1: { textColor: [...C.green] },
            2: { textColor: [...C.red] },
          },
          alternateRowStyles: { fillColor: [...C.bg] },
          didDrawPage() { header(`Analysis: ${specLabel}`, 'vendor analysis — continued'); },
        });
        y = doc.lastAutoTable.finalY + 10;
      }

      // ── Conclusion ──────────────────────────────────────────────────
      if (y + 24 > pageH - 16) { doc.addPage(); header(`Analysis: ${specLabel}`, 'conclusion'); y = 26; }
      y = sectionHead('Analysis Conclusion', y);

      const concLines = doc.splitTextToSize(strip(device.conclusion || ''), contentW - 10);
      const concH     = concLines.length * 5 + 14;
      doc.setFillColor(...C.orangeL);
      doc.roundedRect(ML, y, contentW, concH, 2, 2, 'F');
      doc.setFillColor(...C.orange);
      doc.rect(ML, y, 3, concH, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.ink);
      doc.text(concLines, ML + 8, y + 8);

      if (device.recommended_vendor) {
        const recY = y + concH + 5;
        if (recY + 8 < pageH - 16) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(...C.green);
          doc.text(`Recommended: ${short(device.recommended_vendor, 50)}`, ML, recY + 5);
        }
      }
    });

    // ════════════════════════════════════════════════════════════════════
    // LAST PAGE — FINAL SCORES & OVERALL
    // ════════════════════════════════════════════════════════════════════
    doc.addPage();
    header('Overall Procurement Recommendation', 'Final vendor ranking and strategic summary');
    y = 26;

    y = sectionHead('Final Compliance Rankings', y);

    autoTable(doc, {
      head: [['Rank', 'Vendor', 'Average Score', ...devices.map(d => short(d.device_name, 24)), 'Recommended For']],
      body: offer_files
        .map(v => ({ v, avg: avgScore(v) }))
        .sort((a, b) => b.avg - a.avg)
        .map(({ v, avg }, ri) => [
          ri + 1,
          short(v, 38),
          `${avg}%`,
          ...devices.map(d => `${d.compliance_scores?.[v] ?? 0}%`),
          devices
            .filter(d => d.recommended_vendor === v)
            .map(d => short(d.device_name, 18))
            .join(', ') || '—',
        ]),
      startY: y,
      margin: { left: ML, right: MR },
      styles: { fontSize: 8, cellPadding: 3.5, textColor: [...C.dark], lineColor: [...C.light], lineWidth: 0.15 },
      headStyles: { fillColor: [...C.ink], textColor: [...C.white], fontStyle: 'bold', fontSize: 7.5, cellPadding: 4 },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        1: { fontStyle: 'bold' },
        2: { halign: 'center', fontStyle: 'bold' },
      },
      alternateRowStyles: { fillColor: [...C.bg] },
      didParseCell(data) {
        if (data.section !== 'body') return;
        const col = data.column.index;
        if (col === 2) {
          const v = parseInt(String(data.cell.raw));
          if (!isNaN(v)) data.cell.styles.textColor = scoreColor(v);
        }
        if (col >= 3 && col < 3 + devices.length) {
          const v = parseInt(String(data.cell.raw));
          if (!isNaN(v)) { data.cell.styles.textColor = scoreColor(v); data.cell.styles.halign = 'center'; }
        }
        if (col === 0 && data.row.index === 0) {
          data.cell.styles.textColor = [...C.orange];
          data.cell.styles.fontSize  = 10;
        }
      },
    });

    y = doc.lastAutoTable.finalY + 12;

    y = sectionHead('Strategic Recommendation', y);
    const finalLines = doc.splitTextToSize(strip(overall_conclusion), contentW - 10);
    const finalH     = finalLines.length * 5.2 + 14;
    if (y + finalH > pageH - 16) { doc.addPage(); header('Overall Procurement Recommendation', 'continued'); y = 26; }
    doc.setFillColor(...C.blueL);
    doc.roundedRect(ML, y, contentW, finalH, 2, 2, 'F');
    doc.setFillColor(...C.blue);
    doc.rect(ML, y, 3, finalH, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C.ink);
    doc.text(finalLines, ML + 8, y + 8);

    // ── Stamp footer on every page except cover ──────────────────────────
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 2; i <= totalPages; i++) {
      doc.setPage(i);
      footer(i, totalPages);
    }

    doc.save(`compliance-audit-${dateISO}.pdf`);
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

          {/* Excel template download — visible after analysis */}
          {result && (
            <button
              onClick={handleDownloadExcel}
              title="Download a pre-filled Excel template with Parameter and Specification columns ready — vendor cells left blank for manual entry"
              className="flex items-center gap-2 px-5 py-2 rounded-xl
                border border-emerald-200 bg-emerald-50 hover:bg-emerald-100
                active:scale-95 text-emerald-700 font-semibold text-[13px]
                shadow-sm transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Download Vendor Input Template (.xlsx)
            </button>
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

              {/* Action buttons */}
              <div className="flex items-center gap-2.5">
                {lastPayload && (
                  <button
                    onClick={handleReanalyze}
                    disabled={isAnalyzing}
                    title="Re-run analysis with the same files (no re-upload needed)"
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl
                      border border-slate-200 bg-white hover:bg-slate-50
                      active:scale-95 text-slate-700 font-semibold text-[13px]
                      shadow-sm transition-all disabled:opacity-50 disabled:cursor-wait"
                  >
                    <RefreshCw className={`w-4 h-4 ${isAnalyzing ? 'animate-spin' : ''}`} />
                    Re-Analyse
                  </button>
                )}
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
            </div>

            {/* Device sections */}
            {result.devices?.map((device, idx) => (
              <DeviceSection key={device.device_name + idx} device={device} index={idx} />
            ))}

            {/* Radar / score chart */}
            <VendorRadarChart
              devices={result.devices}
              offerFiles={result.offer_files}
            />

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