import React from 'react';
import {
  RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell,
} from 'recharts';
import { Activity } from 'lucide-react';

// Palette — enough for up to 8 vendors
const COLORS = [
  '#f97316', // orange
  '#3b82f6', // blue
  '#10b981', // emerald
  '#8b5cf6', // violet
  '#ef4444', // red
  '#06b6d4', // cyan
  '#84cc16', // lime
  '#ec4899', // pink
];

// ── Custom tooltip ────────────────────────────────────────────────────
function RadarTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-[12px]">
      <p className="font-bold text-slate-700 mb-1.5">{label}</p>
      {payload.map(p => (
        <div key={p.name} className="flex items-center gap-2 py-0.5">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
          <span className="text-slate-500">{p.name}:</span>
          <span className="font-bold text-slate-700 ml-auto pl-4">{p.value}%</span>
        </div>
      ))}
    </div>
  );
}

function BarTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-[12px]">
      <p className="font-bold text-slate-700 mb-1">{label}</p>
      <p className="font-bold" style={{ color: payload[0].fill }}>{payload[0].value}%</p>
    </div>
  );
}

// ── Radar mode (3+ devices) ───────────────────────────────────────────
function MultiDeviceRadar({ devices, offerFiles }) {
  const vendorKeys = offerFiles.map(v => v.replace(/\.[^/.]+$/, ''));

  const data = devices.map(device => {
    const short = device.device_name.replace(/\.[^/.]+$/, '');
    const entry = { device: short };
    offerFiles.forEach((vendor, i) => {
      entry[vendorKeys[i]] = device.compliance_scores?.[vendor] ?? 0;
    });
    return entry;
  });

  return (
    <ResponsiveContainer width="100%" height={340}>
      <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
        <PolarGrid stroke="#e2e8f0" />
        <PolarAngleAxis
          dataKey="device"
          tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
          tickLine={false}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 100]}
          tickCount={5}
          tick={{ fontSize: 9, fill: '#94a3b8' }}
          axisLine={false}
          tickLine={false}
        />
        {vendorKeys.map((vendor, i) => (
          <Radar
            key={vendor}
            name={vendor}
            dataKey={vendor}
            stroke={COLORS[i % COLORS.length]}
            fill={COLORS[i % COLORS.length]}
            fillOpacity={0.12}
            strokeWidth={2.5}
            dot={{ r: 3, fill: COLORS[i % COLORS.length] }}
          />
        ))}
        <Tooltip content={<RadarTooltip />} />
        <Legend
          wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
          formatter={(name, entry) => (
            <span style={{ color: entry.color, fontWeight: 600 }}>{name}</span>
          )}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}

// ── Bar mode (1–2 devices) ────────────────────────────────────────────
function SingleDeviceBars({ devices, offerFiles }) {
  const device = devices[0];
  const data = offerFiles.map((vendor, i) => ({
    vendor: vendor.replace(/\.[^/.]+$/, ''),
    score:  device.compliance_scores?.[vendor] ?? 0,
    color:  COLORS[i % COLORS.length],
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 32, top: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tickCount={6}
          tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false}
          tickFormatter={v => `${v}%`}
        />
        <YAxis type="category" dataKey="vendor" width={100}
          tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} axisLine={false} tickLine={false}
        />
        <Tooltip content={<BarTooltip />} cursor={{ fill: '#f8fafc' }} />
        <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={20}>
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ── Main component ────────────────────────────────────────────────────
export default function VendorRadarChart({ devices, offerFiles }) {
  if (!devices?.length || !offerFiles?.length) return null;

  const useRadar = devices.length >= 3;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">

      {/* Header */}
      <div className="bg-gradient-to-r from-[#0D1117] to-[#161B27] px-6 py-4
        flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/20 border border-orange-500/30
            flex items-center justify-center">
            <Activity className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h3 className="text-white font-bold text-[15px]">
              {useRadar ? 'Compliance Radar' : 'Vendor Compliance Scores'}
            </h3>
            <p className="text-slate-500 text-[11px]">
              {useRadar
                ? 'Cross-device compliance profile per vendor'
                : `Compliance scores for ${devices[0]?.device_name?.replace(/\.[^/.]+$/, '')}`}
            </p>
          </div>
        </div>

        {/* Quick legend — vendor → colour */}
        <div className="hidden md:flex flex-wrap justify-end gap-2 max-w-[340px]">
          {offerFiles.map((vendor, i) => (
            <span key={vendor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                text-[11px] font-semibold bg-white/5 text-slate-300 border border-white/10">
              <span className="w-2 h-2 rounded-full shrink-0"
                style={{ background: COLORS[i % COLORS.length] }} />
              {vendor.replace(/\.[^/.]+$/, '')}
            </span>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="px-6 py-6">
        {useRadar
          ? <MultiDeviceRadar devices={devices} offerFiles={offerFiles} />
          : <SingleDeviceBars devices={devices} offerFiles={offerFiles} />
        }
      </div>

      {/* Score table below chart */}
      <div className="border-t border-slate-100 px-6 py-4 bg-slate-50/50">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
          Score breakdown
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] border-collapse">
            <thead>
              <tr>
                <th className="text-left text-[11px] font-bold text-slate-400 pb-2 pr-6">Vendor</th>
                {devices.map(d => (
                  <th key={d.device_name}
                    className="text-center text-[11px] font-bold text-slate-400 pb-2 px-3">
                    {d.device_name.replace(/\.[^/.]+$/, '')}
                  </th>
                ))}
                {devices.length > 1 && (
                  <th className="text-center text-[11px] font-bold text-slate-500 pb-2 px-3">Avg</th>
                )}
              </tr>
            </thead>
            <tbody>
              {offerFiles.map((vendor, i) => {
                const scores = devices.map(d => d.compliance_scores?.[vendor] ?? 0);
                const avg    = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
                const color  = COLORS[i % COLORS.length];
                return (
                  <tr key={vendor} className="border-t border-slate-100">
                    <td className="py-2 pr-6 font-semibold text-slate-700">
                      <span className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: color }} />
                        {vendor.replace(/\.[^/.]+$/, '')}
                      </span>
                    </td>
                    {scores.map((s, j) => (
                      <td key={j} className="text-center px-3 py-2">
                        <span className={`font-bold ${s >= 80 ? 'text-emerald-600' : s >= 55 ? 'text-amber-600' : 'text-red-600'}`}>
                          {s}%
                        </span>
                      </td>
                    ))}
                    {devices.length > 1 && (
                      <td className="text-center px-3 py-2">
                        <span className={`font-bold ${avg >= 80 ? 'text-emerald-600' : avg >= 55 ? 'text-amber-600' : 'text-red-600'}`}>
                          {avg}%
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
