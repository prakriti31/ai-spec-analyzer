import React from 'react';

const getAuditStyle = (text) => {
  if (!text) return 'bg-white';
  const val = String(text).toUpperCase();
  if (val.includes('NOT SPECIFIED') || val.includes('MISSING')) return 'bg-orange-50 text-orange-900 border-l-2 border-orange-300';
  if (val.includes('DRASTIC') || val.includes('CRITICAL')) return 'bg-red-50 text-red-900 border-l-4 border-red-500 font-bold';
  if (val.includes('SUPERIOR')) return 'bg-emerald-50 text-emerald-900 border-l-4 border-emerald-500';
  return 'bg-white text-gray-700';
};

export default function ComparisonTable({ data }) {
  const cols = data?.columns || [];
  const rows = data?.rows || [];

  if (cols.length === 0) return null;

  return (
    <div className="my-8 rounded-xl border border-gray-300 shadow-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="bg-[#2F2F2F] text-white">
            <tr>
              {cols.map((col, i) => (
                <th key={i} className={`p-4 font-bold uppercase tracking-widest text-xs border-r border-gray-600 ${i === 0 ? 'sticky left-0 bg-[#2F2F2F] z-30' : ''}`}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-gray-200 hover:bg-gray-50 transition-all">
                {cols.map((col, j) => (
                  <td key={j} className={`p-4 border-r border-gray-100 ${j === 0 ? 'font-bold sticky left-0 bg-white z-20 shadow-md' : getAuditStyle(row[col])}`}>
                    {row[col] || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}