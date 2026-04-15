import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Award } from 'lucide-react';
import ComparisonTable from './ComparisonTable';

// ── Compliance badge per vendor ────────────────────────────────────────
function ComplianceBadge({ vendor, score, isRecommended }) {
  const tier =
    score >= 80 ? 'green' :
    score >= 55 ? 'yellow' :
                  'red';

  const styles = {
    green:  'bg-green-50  border-green-300  text-green-800',
    yellow: 'bg-yellow-50 border-yellow-300 text-yellow-800',
    red:    'bg-red-50    border-red-300    text-red-800',
  };
  const barColor = {
    green:  'bg-green-500',
    yellow: 'bg-yellow-500',
    red:    'bg-red-500',
  };

  return (
    <div
      className={`relative border-2 rounded-xl p-4 min-w-[170px] max-w-[220px]
        ${styles[tier]} ${isRecommended ? 'ring-2 ring-offset-2 ring-green-400' : ''}`}
    >
      {isRecommended && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap
          bg-green-500 text-white text-[10px] font-bold px-3 py-0.5 rounded-full
          flex items-center gap-1">
          <Award className="w-3 h-3" /> BEST MATCH
        </div>
      )}
      <div className="text-3xl font-bold mt-1">{score}%</div>
      {/* progress bar */}
      <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2 mb-2">
        <div
          className={`h-1.5 rounded-full transition-all ${barColor[tier]}`}
          style={{ width: `${Math.min(score, 100)}%` }}
        />
      </div>
      <div className="text-xs font-semibold truncate" title={vendor}>{vendor}</div>
      <div className="text-xs opacity-60 mt-0.5">compliance score</div>
    </div>
  );
}

// ── Pros / Cons card per vendor ────────────────────────────────────────
function VendorCard({ vendor, pros, cons }) {
  const hasPros = pros?.length > 0;
  const hasCons = cons?.length > 0;
  if (!hasPros && !hasCons) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col gap-3">
      <h5
        className="font-bold text-gray-800 text-sm border-b border-gray-100 pb-2 truncate"
        title={vendor}
      >
        {vendor}
      </h5>

      {hasPros && (
        <div>
          <div className="text-xs font-bold text-green-700 mb-1.5 flex items-center gap-1">
            ✅ Matching Parameters
          </div>
          <ul className="space-y-1">
            {pros.map((p, i) => (
              <li
                key={i}
                title={p}
                className="text-xs text-gray-600 bg-green-50 rounded px-2 py-1 truncate"
              >
                • {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasCons && (
        <div>
          <div className="text-xs font-bold text-red-700 mb-1.5">❌ Discrepancies</div>
          <ul className="space-y-1">
            {cons.map((c, i) => (
              <li
                key={i}
                title={c}
                className="text-xs text-gray-600 bg-red-50 rounded px-2 py-1 truncate"
              >
                • {c}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Main DeviceSection ─────────────────────────────────────────────────
export default function DeviceSection({ device, index }) {
  const [expanded, setExpanded] = useState(true);

  const {
    device_name,
    columns,
    rows,
    conclusion,
    recommended_vendor,
    compliance_scores,
    pros,
    cons,
  } = device;

  // Columns that are vendor offer files (exclude Parameter, Specification, Notes)
  const offerCols = (columns || []).filter(
    c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification'
  );

  // Quick stats — use _status fields when available (multi-device flow),
  // fall back to Notes parsing for the legacy single-table flow
  const hasStatusFields = offerCols.length > 0 &&
    (rows || []).some(r => r[`${offerCols[0]}_status`]);

  const mismatchCount = hasStatusFields
    ? (rows || []).filter(r =>
        offerCols.some(v => r[`${v}_status`] === 'DOES NOT SATISFY')
      ).length
    : (rows || []).filter(r =>
        (r['Notes'] || '').startsWith('❌') || (r['Notes'] || '').includes('Mismatch')
      ).length;

  const missingCount = hasStatusFields
    ? (rows || []).filter(r =>
        (r['Specification'] && r['Specification'] !== '—') &&
        offerCols.every(v =>
          r[`${v}_status`] === 'NOT SPECIFIED' || !r[`${v}_status`]
        )
      ).length
    : (rows || []).filter(r =>
        (r['Notes'] || '').startsWith('⚠️') || (r['Notes'] || '').includes('Missing')
      ).length;

  const compliantCount = hasStatusFields
    ? (rows || []).filter(r =>
        offerCols.length > 0 &&
        offerCols.every(v => r[`${v}_status`] === 'SATISFIES')
      ).length
    : (rows || []).length - mismatchCount - missingCount;

  const showVendorCards = offerCols.some(
    v => pros?.[v]?.length || cons?.[v]?.length
  );

  return (
    <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden">

      {/* ── Device header (clickable to collapse) ── */}
      <div
        className="bg-[#2F2F2F] text-white px-6 py-5 flex items-center justify-between
          cursor-pointer select-none"
        onClick={() => setExpanded(e => !e)}
      >
        <div>
          <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">
            Device {index + 1}
          </div>
          <h2 className="text-lg font-bold">{device_name}</h2>
          <div className="flex flex-wrap gap-4 mt-1.5 text-xs">
            <span className="text-gray-400">{(rows || []).length} parameters</span>
            <span className="text-green-400">✅ {compliantCount} compliant</span>
            <span className="text-red-400">❌ {mismatchCount} mismatch</span>
            <span className="text-yellow-400">⚠️ {missingCount} missing</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {recommended_vendor && (
            <div className="hidden md:flex items-center gap-1.5 text-xs bg-green-600
              text-white px-3 py-1.5 rounded-full font-semibold max-w-[220px] truncate">
              <Award className="w-3.5 h-3.5 flex-shrink-0" />
              {recommended_vendor}
            </div>
          )}
          {expanded
            ? <ChevronUp  className="w-5 h-5 text-gray-400 flex-shrink-0" />
            : <ChevronDown className="w-5 h-5 text-gray-400 flex-shrink-0" />
          }
        </div>
      </div>

      {/* ── Expandable body ── */}
      {expanded && (
        <div className="p-6 space-y-8">

          {/* Compliance scores */}
          <div>
            <SectionLabel>Vendor Compliance Scores</SectionLabel>
            <div className="flex flex-wrap gap-5 mt-3">
              {offerCols.map(vendor => (
                <ComplianceBadge
                  key={vendor}
                  vendor={vendor}
                  score={compliance_scores?.[vendor] ?? 0}
                  isRecommended={vendor === recommended_vendor}
                />
              ))}
            </div>
          </div>

          {/* Parameter comparison table */}
          <div>
            <SectionLabel>Parameter Comparison</SectionLabel>
            <ComparisonTable data={{ columns, rows }} offerFiles={offerCols} />
          </div>

          {/* Vendor pros / cons */}
          {showVendorCards && (
            <div>
              <SectionLabel>Vendor Analysis</SectionLabel>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-3">
                {offerCols.map(vendor => (
                  <VendorCard
                    key={vendor}
                    vendor={vendor}
                    pros={pros?.[vendor]}
                    cons={cons?.[vendor]}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Device conclusion */}
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-5">
            <h4 className="font-bold text-orange-800 mb-2 text-sm uppercase tracking-wide">
              🔍 Device Conclusion
            </h4>
            <p className="text-gray-700 leading-relaxed text-sm">{conclusion}</p>
            {recommended_vendor && (
              <div className="mt-4 inline-flex items-center gap-2 bg-green-500
                text-white px-4 py-1.5 rounded-full text-sm font-semibold shadow">
                <Award className="w-4 h-4" />
                Recommended Vendor: {recommended_vendor}
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
      {children}
    </p>
  );
}