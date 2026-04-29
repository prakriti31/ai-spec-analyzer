import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Award, CheckCircle2, XCircle, AlertCircle, TrendingUp } from 'lucide-react';
import ComparisonTable from './ComparisonTable';

// ── Score tier helpers ─────────────────────────────────────────────────
function scoreTier(score) {
  if (score >= 80) return 'green';
  if (score >= 55) return 'yellow';
  return 'red';
}

const TIER_STYLES = {
  green:  { card: 'border-emerald-200 bg-emerald-50/60', bar: 'bg-emerald-500', score: 'text-emerald-700', ring: 'ring-emerald-400' },
  yellow: { card: 'border-amber-200   bg-amber-50/60',   bar: 'bg-amber-400',   score: 'text-amber-700',   ring: 'ring-amber-400'   },
  red:    { card: 'border-red-200     bg-red-50/60',      bar: 'bg-red-500',     score: 'text-red-700',     ring: 'ring-red-400'     },
};

// ── Circular progress ring ─────────────────────────────────────────────
function ScoreRing({ score, size = 56 }) {
  const tier   = scoreTier(score);
  const radius = (size - 8) / 2;
  const circ   = 2 * Math.PI * radius;
  const dash   = (score / 100) * circ;
  const color  = tier === 'green' ? '#10b981' : tier === 'yellow' ? '#f59e0b' : '#ef4444';

  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size/2} cy={size/2} r={radius} fill="none"
        stroke="#e2e8f0" strokeWidth="5" />
      <circle cx={size/2} cy={size/2} r={radius} fill="none"
        stroke={color} strokeWidth="5"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 0.6s ease' }}
      />
    </svg>
  );
}

// ── Vendor compliance card ─────────────────────────────────────────────
function VendorScoreCard({ vendor, score, isRecommended }) {
  const tier = scoreTier(score);
  const t    = TIER_STYLES[tier];
  const shortName = vendor.replace(/\.[^/.]+$/, '');

  return (
    <div className={`relative border rounded-xl p-4 min-w-[160px]
      transition-all hover:shadow-md ${t.card}
      ${isRecommended ? `ring-2 ring-offset-2 ${t.ring}` : ''}`}>

      {isRecommended && (
        <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap
          flex items-center gap-1 bg-emerald-500 text-white text-[9px] font-bold
          px-2.5 py-0.5 rounded-full shadow-sm">
          <Award className="w-2.5 h-2.5" />
          BEST MATCH
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center shrink-0">
          <ScoreRing score={score} size={52} />
          <span className={`absolute text-[13px] font-bold rotate-90 ${t.score}`}>
            {score}%
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-slate-700 truncate" title={vendor}>
            {shortName}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">compliance</p>
          <div className="w-full bg-white/70 rounded-full h-1 mt-1.5">
            <div className={`h-1 rounded-full transition-all ${t.bar}`}
              style={{ width: `${Math.min(score, 100)}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Vendor pro/con analysis card ───────────────────────────────────────
function VendorAnalysisCard({ vendor, pros, cons }) {
  const hasPros = pros?.length > 0;
  const hasCons = cons?.length > 0;
  if (!hasPros && !hasCons) return null;
  const shortName = vendor.replace(/\.[^/.]+$/, '');

  return (
    <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-sm
      hover:shadow-md transition-shadow">
      <div className="bg-slate-50 border-b border-slate-100 px-4 py-2.5 flex items-center gap-2">
        <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
        <h5 className="font-bold text-slate-700 text-[13px] truncate" title={vendor}>
          {shortName}
        </h5>
      </div>
      <div className="p-4 flex flex-col gap-3">
        {hasPros && (
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Compliant Parameters
            </div>
            <ul className="space-y-1">
              {pros.map((p, i) => (
                <li key={i} title={p}
                  className="text-[11px] text-slate-600 bg-emerald-50 border border-emerald-100
                    rounded-md px-2.5 py-1 truncate">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        )}
        {hasCons && (
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-700 mb-1.5">
              <XCircle className="w-3.5 h-3.5" />
              Discrepancies
            </div>
            <ul className="space-y-1">
              {cons.map((c, i) => (
                <li key={i} title={c}
                  className="text-[11px] text-slate-600 bg-red-50 border border-red-100
                    rounded-md px-2.5 py-1 truncate">
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Mini stat pill ─────────────────────────────────────────────────────
function MiniStat({ icon, value, label, color }) {
  const cls = {
    green:  'text-emerald-400',
    red:    'text-red-400',
    yellow: 'text-amber-400',
    slate:  'text-slate-400',
  };
  return (
    <div className="flex items-center gap-1 text-[12px]">
      <span className={cls[color]}>{icon}</span>
      <span className="font-bold text-white">{value}</span>
      <span className="text-slate-400">{label}</span>
    </div>
  );
}

// ── Main DeviceSection ─────────────────────────────────────────────────
export default function DeviceSection({ device, index }) {
  const [expanded, setExpanded] = useState(true);

  const {
    device_name, columns, rows, conclusion,
    recommended_vendor, compliance_scores, pros, cons,
  } = device;

  const offerCols = (columns || []).filter(
    c => c !== 'Parameter' && c !== 'Notes' && c !== 'Specification',
  );

  const hasStatusFields = offerCols.length > 0 &&
    (rows || []).some(r => r[`${offerCols[0]}_status`]);

  const mismatchCount = hasStatusFields
    ? (rows || []).filter(r => offerCols.some(v => r[`${v}_status`] === 'DOES NOT SATISFY')).length
    : (rows || []).filter(r => (r.Notes || '').startsWith('❌')).length;

  const missingCount = hasStatusFields
    ? (rows || []).filter(r =>
        (r.Specification && r.Specification !== '—') &&
        offerCols.every(v => r[`${v}_status`] === 'NOT SPECIFIED' || !r[`${v}_status`])
      ).length
    : (rows || []).filter(r => (r.Notes || '').startsWith('⚠️')).length;

  const compliantCount = hasStatusFields
    ? (rows || []).filter(r => offerCols.length > 0 &&
        offerCols.every(v => r[`${v}_status`] === 'SATISFIES')).length
    : (rows || []).length - mismatchCount - missingCount;

  const showVendorCards = offerCols.some(v => pros?.[v]?.length || cons?.[v]?.length);
  const shortDeviceName = device_name.replace(/\.[^/.]+$/, '');
  const shortRecVendor  = recommended_vendor?.replace(/\.[^/.]+$/, '') || '';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden
      transition-shadow hover:shadow-md">

      {/* ── Header ── */}
      <div
        className="bg-gradient-to-r from-[#0D1117] to-[#161B27] px-6 py-5
          flex items-center justify-between cursor-pointer select-none group"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="min-w-0">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
            Specification {index + 1}
          </div>
          <h2 className="text-[15px] font-bold text-white truncate" title={device_name}>
            {shortDeviceName}
          </h2>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <MiniStat icon="●" value={(rows || []).length} label="params"     color="slate" />
            <span className="text-slate-700 text-[10px]">·</span>
            <MiniStat icon="✓" value={compliantCount}     label="compliant"  color="green"  />
            <MiniStat icon="✗" value={mismatchCount}      label="mismatch"   color="red"    />
            <MiniStat icon="!" value={missingCount}        label="unspecified" color="yellow" />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 ml-4">
          {shortRecVendor && (
            <div className="hidden md:flex items-center gap-1.5 text-[11px]
              bg-emerald-600/20 text-emerald-400 border border-emerald-600/30
              px-3 py-1.5 rounded-full font-semibold max-w-[200px] truncate">
              <Award className="w-3.5 h-3.5 shrink-0" />
              {shortRecVendor}
            </div>
          )}
          <div className="w-7 h-7 rounded-full bg-white/5 group-hover:bg-white/10
            flex items-center justify-center transition-colors">
            {expanded
              ? <ChevronUp   className="w-4 h-4 text-slate-400" />
              : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      {expanded && (
        <div className="divide-y divide-slate-100">

          {/* Compliance scores */}
          <div className="px-6 py-5">
            <SectionLabel icon={<Award className="w-3.5 h-3.5" />}>
              Vendor Compliance Scores
            </SectionLabel>
            <div className="flex flex-wrap gap-3 mt-3">
              {offerCols.map(vendor => (
                <VendorScoreCard
                  key={vendor}
                  vendor={vendor}
                  score={compliance_scores?.[vendor] ?? 0}
                  isRecommended={vendor === recommended_vendor}
                />
              ))}
            </div>
          </div>

          {/* Parameter table */}
          <div className="px-6 py-5">
            <SectionLabel icon={<AlertCircle className="w-3.5 h-3.5" />}>
              Parameter Comparison
            </SectionLabel>
            <div className="mt-3">
              <ComparisonTable data={{ columns, rows }} offerFiles={offerCols} />
            </div>
          </div>

          {/* Vendor analysis cards */}
          {showVendorCards && (
            <div className="px-6 py-5">
              <SectionLabel icon={<TrendingUp className="w-3.5 h-3.5" />}>
                Vendor Analysis
              </SectionLabel>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {offerCols.map(vendor => (
                  <VendorAnalysisCard
                    key={vendor}
                    vendor={vendor}
                    pros={pros?.[vendor]}
                    cons={cons?.[vendor]}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Conclusion */}
          <div className="px-6 py-5">
            <div className="rounded-xl overflow-hidden border border-orange-200/80">
              <div className="bg-gradient-to-r from-orange-500/10 to-amber-500/5
                border-b border-orange-200/60 px-4 py-3 flex items-center justify-between">
                <span className="text-[12px] font-bold text-orange-700 uppercase tracking-wide">
                  Analysis Conclusion
                </span>
                {shortRecVendor && (
                  <div className="flex items-center gap-1.5 bg-emerald-500 text-white
                    text-[11px] font-bold px-3 py-1 rounded-full shadow-sm">
                    <Award className="w-3 h-3" />
                    {shortRecVendor}
                  </div>
                )}
              </div>
              <div className="px-4 py-4 bg-orange-50/30">
                <p className="text-slate-700 text-[13px] leading-relaxed">{conclusion}</p>
              </div>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}

function SectionLabel({ icon, children }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] font-bold
      text-slate-400 uppercase tracking-widest">
      {icon}
      {children}
    </div>
  );
}
