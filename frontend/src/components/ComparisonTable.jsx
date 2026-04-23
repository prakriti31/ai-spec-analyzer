import React from 'react';

// ── Compliance status badge ────────────────────────────────────────────

const STATUS_CONFIG = {
  'SATISFIES': {
    label: '✓ Satisfies',
    classes: 'bg-green-100 text-green-800 border border-green-300',
  },
  'DOES NOT SATISFY': {
    label: '✗ Does Not Satisfy',
    classes: 'bg-red-100 text-red-800 border border-red-400 font-bold',
  },
  'NOT SPECIFIED': {
    label: '— Not Specified',
    classes: 'bg-gray-100 text-gray-500 border border-gray-300',
  },
  'INFORMATIONAL': {
    label: 'ℹ Info Only',
    classes: 'bg-blue-50 text-blue-700 border border-blue-300',
  },
};

function StatusBadge({ status }) {
  if (!status) return null;
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG['NOT SPECIFIED'];
  return (
    <span
      className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px]
        font-semibold tracking-wide leading-tight whitespace-nowrap ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

// ── Row background based on overall compliance ─────────────────────────

function getRowBg(row, offerFiles) {
  if (!offerFiles?.length) return '';
  const statuses = offerFiles.map(v => row[`${v}_status`] || '');
  if (statuses.every(s => s === 'SATISFIES'))        return 'bg-green-50/40';
  if (statuses.some(s  => s === 'DOES NOT SATISFY')) return 'bg-red-50/30';
  if (statuses.every(s => s === 'NOT SPECIFIED'))    return 'bg-gray-50';
  return '';
}

// ── Notes cell text colour ─────────────────────────────────────────────

function getNoteClass(text) {
  if (!text) return 'text-gray-400';
  const t = String(text);
  if (t.startsWith('✅') || t.includes('All vendors satisfy'))
    return 'text-green-700';
  if (t.startsWith('❌') || t.includes('Does not satisfy') || t.includes('DOES NOT SATISFY'))
    return 'text-red-700 font-semibold';
  if (t.startsWith('⚠️') || t.includes('Not provided') || t.includes('NOT SPECIFIED'))
    return 'text-orange-700';
  if (t.startsWith('ℹ️') || t.includes('No spec requirement') || t.includes('INFORMATIONAL'))
    return 'text-blue-700';
  return 'text-gray-600';
}

// ── Range fit progress bar ─────────────────────────────────────────────

function RangeFitBar({ pct }) {
  const color =
    pct >= 100 ? 'bg-green-500' :
    pct >= 60  ? 'bg-yellow-500' :
                 'bg-red-500';
  return (
    <div className="mt-1 w-full min-w-[80px]">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-[9px] text-gray-500 font-medium">Range fit</span>
        <span className="text-[9px] font-bold text-gray-700">{pct}%</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-1">
        <div
          className={`h-1 rounded-full transition-all ${color}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
    </div>
  );
}

// ── Empty-row detection ────────────────────────────────────────────────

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

  // Safety-net: drop rows the backend already filtered but may have slipped through
  const rows = rawRows.filter(row => !isEmptyRow(row, offerFiles));

  if (cols.length === 0) return null;

  const offerSet = new Set(offerFiles);

  return (
    <div className="my-6 rounded-xl border border-gray-300 shadow-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">

          {/* ── Header ── */}
          <thead className="bg-[#2F2F2F] text-white">
            <tr>
              {cols.map((col, i) => (
                <th
                  key={i}
                  className={[
                    'p-4 font-bold uppercase tracking-widest text-xs border-r border-gray-600',
                    i === 0
                      ? 'sticky left-0 bg-[#2F2F2F] z-30 min-w-[180px]'
                      : '',
                    col === 'Specification'
                      ? 'bg-blue-900 min-w-[150px]'
                      : '',
                    offerSet.has(col)
                      ? 'min-w-[165px]'
                      : '',
                    col === 'Notes'
                      ? 'min-w-[220px]'
                      : '',
                  ].filter(Boolean).join(' ')}
                >
                  {col}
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
                  className={`border-b border-gray-200 transition-colors hover:brightness-95 ${rowBg}`}
                >
                  {cols.map((col, j) => {
                    const isParam   = j === 0;
                    const isSpec    = col === 'Specification';
                    const isVendor  = offerSet.has(col);
                    const isNotes   = col === 'Notes';
                    const cellVal   = row[col] ?? '—';
                    const status    = isVendor ? row[`${col}_status`]  : undefined;
                    const rangeFit  = isVendor ? row[`${col}_range_fit`] : undefined;

                    return (
                      <td
                        key={j}
                        className={[
                          'p-3 border-r border-gray-100 align-top',
                          isParam
                            ? 'font-semibold sticky left-0 bg-white z-20 shadow-md text-gray-800'
                            : '',
                          isSpec
                            ? 'bg-blue-50/60 font-medium text-blue-900 text-sm'
                            : '',
                          isNotes
                            ? `text-xs leading-relaxed ${getNoteClass(cellVal)}`
                            : '',
                          !isParam && !isSpec && !isVendor && !isNotes
                            ? 'text-gray-700 text-sm'
                            : '',
                        ].filter(Boolean).join(' ')}
                      >
                        {isVendor ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="text-sm text-gray-800 leading-snug">
                              {cellVal}
                            </span>
                            <StatusBadge status={status} />
                            {rangeFit !== undefined && <RangeFitBar pct={rangeFit} />}
                          </div>
                        ) : (
                          <span className="text-sm leading-snug">{cellVal}</span>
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
        <div className="flex flex-wrap gap-3 px-4 py-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-500">
          <span className="font-semibold text-gray-400 uppercase tracking-wide mr-1">Legend:</span>
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
            <span key={key} className={`px-2 py-0.5 rounded border ${cfg.classes}`}>
              {cfg.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
