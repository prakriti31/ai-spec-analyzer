import React from 'react';

// ── Status config ──────────────────────────────────────────────────────
const STATUS_CONFIG = {
  'SATISFIES': {
    label:   'Satisfies',
    classes: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    dot:     'bg-emerald-500',
  },
  'DOES NOT SATISFY': {
    label:   'Does Not Satisfy',
    classes: 'bg-red-50 text-red-700 border border-red-200 font-semibold',
    dot:     'bg-red-500',
  },
  'NOT SPECIFIED': {
    label:   'Not Specified',
    classes: 'bg-slate-100 text-slate-500 border border-slate-200',
    dot:     'bg-slate-400',
  },
  'INFORMATIONAL': {
    label:   'Info Only',
    classes: 'bg-blue-50 text-blue-700 border border-blue-200',
    dot:     'bg-blue-500',
  },
};

function StatusBadge({ status }) {
  if (!status) return null;
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG['NOT SPECIFIED'];
  return (
    <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full
      text-[10px] font-semibold leading-tight whitespace-nowrap ${cfg.classes}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

// ── Row background by worst status ────────────────────────────────────
function getRowBg(row, offerFiles) {
  if (!offerFiles?.length) return '';
  const statuses = offerFiles.map(v => row[`${v}_status`] || '');
  if (statuses.every(s => s === 'SATISFIES'))        return 'bg-emerald-50/30';
  if (statuses.some(s  => s === 'DOES NOT SATISFY')) return 'bg-red-50/25';
  return '';
}

// ── Notes text colour ──────────────────────────────────────────────────
function getNoteClass(text) {
  if (!text) return 'text-slate-400';
  const t = String(text);
  if (t.startsWith('✅') || t.includes('All vendors satisfy'))                              return 'text-emerald-700';
  if (t.startsWith('❌') || t.includes('Does not satisfy'))                                return 'text-red-700 font-semibold';
  if (t.startsWith('⚠️') || t.includes('Not provided') || t.includes('NOT SPECIFIED'))    return 'text-amber-700';
  if (t.startsWith('ℹ️') || t.includes('No spec requirement'))                            return 'text-blue-700';
  return 'text-slate-500';
}

// ── Range fit progress bar ─────────────────────────────────────────────
function RangeFitBar({ pct }) {
  const color = pct >= 100 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div className="mt-1.5 w-full min-w-[80px]">
      <div className="flex justify-between mb-0.5">
        <span className="text-[9px] text-slate-400 font-medium">Range fit</span>
        <span className="text-[9px] font-bold text-slate-600">{pct}%</span>
      </div>
      <div className="w-full bg-slate-200 rounded-full h-1">
        <div className={`h-1 rounded-full transition-all ${color}`}
          style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  );
}

// ── Empty-row filter ───────────────────────────────────────────────────
const _MISSING = new Set(['—', '-', 'n/a', 'na', 'none', 'null', 'not specified', 'tbd', '']);

function isEmptyRow(row, offerFiles) {
  const specEmpty    = _MISSING.has((row['Specification'] ?? '—').toLowerCase());
  const vendorsEmpty = offerFiles.every(v => _MISSING.has((row[v] ?? '—').toLowerCase()));
  return specEmpty && vendorsEmpty;
}

// ── Main component ─────────────────────────────────────────────────────
export default function ComparisonTable({ data, offerFiles = [] }) {
  const cols    = data?.columns || [];
  const rawRows = data?.rows    || [];
  const rows    = rawRows.filter(row => !isEmptyRow(row, offerFiles));

  if (cols.length === 0) return null;

  const offerSet = new Set(offerFiles);

  return (
    <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">

          {/* ── Header ── */}
          <thead>
            <tr className="bg-[#0D1117]">
              {cols.map((col, i) => (
                <th
                  key={i}
                  className={[
                    'px-4 py-3 text-[11px] font-bold uppercase tracking-widest border-r border-white/5',
                    i === 0
                      ? 'sticky left-0 z-30 bg-[#0D1117] min-w-[170px] text-slate-300'
                      : 'text-slate-400',
                    col === 'Specification'
                      ? 'bg-[#0D1B2E] text-blue-300 min-w-[140px]'
                      : '',
                    offerSet.has(col)
                      ? 'min-w-[160px] text-slate-300'
                      : '',
                    col === 'Notes'
                      ? 'min-w-[210px]'
                      : '',
                  ].filter(Boolean).join(' ')}
                >
                  {col === 'Specification' ? (
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                      {col}
                    </span>
                  ) : offerSet.has(col) ? (
                    <span className="block truncate max-w-[150px]" title={col}>
                      {col.replace(/\.[^/.]+$/, '')}
                    </span>
                  ) : col}
                </th>
              ))}
            </tr>
          </thead>

          {/* ── Body ── */}
          <tbody>
            {rows.map((row, i) => {
              const rowBg = getRowBg(row, offerFiles);
              return (
                <tr
                  key={i}
                  className={`border-b border-slate-100 transition-colors
                    hover:bg-slate-50/80 ${rowBg}`}
                >
                  {cols.map((col, j) => {
                    const isParam  = j === 0;
                    const isSpec   = col === 'Specification';
                    const isVendor = offerSet.has(col);
                    const isNotes  = col === 'Notes';
                    const cellVal  = row[col] ?? '—';
                    const status   = isVendor ? row[`${col}_status`]    : undefined;
                    const rangeFit = isVendor ? row[`${col}_range_fit`] : undefined;

                    return (
                      <td
                        key={j}
                        className={[
                          'px-4 py-3 border-r border-slate-100 align-top',
                          isParam
                            ? 'sticky left-0 z-20 bg-white shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] font-semibold text-slate-800 text-[12px]'
                            : '',
                          isSpec
                            ? 'bg-blue-50/50 text-blue-900 text-[12px] font-medium'
                            : '',
                          isNotes
                            ? `text-[11px] leading-relaxed ${getNoteClass(cellVal)}`
                            : '',
                          !isParam && !isSpec && !isVendor && !isNotes
                            ? 'text-slate-600 text-[12px]'
                            : '',
                        ].filter(Boolean).join(' ')}
                      >
                        {isVendor ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[12px] text-slate-700 leading-snug">{cellVal}</span>
                            <StatusBadge status={status} />
                            {rangeFit !== undefined && <RangeFitBar pct={rangeFit} />}
                          </div>
                        ) : (
                          <span className="text-[12px] leading-snug">{cellVal}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Legend ── */}
      {offerFiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 px-4 py-3
          bg-slate-50 border-t border-slate-200">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-1">
            Legend
          </span>
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
            <span key={key}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                text-[10px] font-semibold ${cfg.classes}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
