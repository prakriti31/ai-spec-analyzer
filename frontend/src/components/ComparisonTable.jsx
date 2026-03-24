import React from 'react';

// Dynamic colorizer: Scans the AI's text and applies colors automatically
const getDynamicColor = (text) => {
  if (!text) return 'bg-white text-gray-800';
  const lowerText = String(text).toLowerCase();
  
  if (lowerText.includes('not specified') || lowerText.includes('not provided')) {
    return 'bg-yellow-100 text-yellow-900 font-medium italic';
  }
  if (lowerText.includes('drastic') || lowerText.includes('non-compliant')) {
    return 'bg-red-100 text-red-900 font-medium border-red-300';
  }
  if (lowerText.includes('superior') || lowerText.includes('exceeds')) {
    return 'bg-green-100 text-green-900 font-medium';
  }
  return 'bg-white text-gray-800';
};

export default function ComparisonTable({ data }) {
  // Extract the dynamically generated columns and rows
  const columns = Array.isArray(data?.columns) ? data.columns : [];
  const rows = Array.isArray(data?.rows) ? data.rows : [];

  if (columns.length === 0) {
    return (
      <div className="mb-8 p-6 rounded-lg bg-red-50 border border-red-200 text-red-800 shadow-sm">
        <h3 className="font-bold text-lg mb-2">⚠️ AI Analysis Error</h3>
        <p>The AI failed to generate the table structure. Please try running the analysis again.</p>
      </div>
    );
  }

  return (
    <div className="mb-8 overflow-x-auto rounded-lg shadow-md border border-gray-300">
      <div className="bg-[#2F2F2F] px-6 py-4">
        <h3 className="text-[#F5F5F0] font-semibold text-lg">Dynamic AI File Comparison</h3>
      </div>
      
      <table className="w-full text-left border-collapse min-w-max">
        <thead>
          <tr className="bg-gray-100 border-b-2 border-gray-300 text-sm font-bold text-gray-700">
            {/* Blindly render whatever columns the AI created */}
            {columns.map((col, idx) => (
              <th key={idx} className={`px-6 py-4 border-r border-gray-200 ${idx === 0 ? 'sticky left-0 bg-gray-100 z-10 shadow-sm' : ''}`}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-sm">
          {rows.length > 0 ? (
            rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-b border-gray-200 hover:bg-gray-50 transition-colors">
                
                {/* Loop through the columns to pull the exact key from the AI's row dictionary */}
                {columns.map((col, colIdx) => (
                  <td 
                    key={colIdx} 
                    className={`px-6 py-4 border-r border-gray-200 ${
                      colIdx === 0 
                        ? 'font-bold text-gray-800 bg-white sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]' 
                        : getDynamicColor(row[col])
                    }`}
                  >
                    {/* Render the value, or a dash if the AI skipped it */}
                    {row[col] || '-'}
                  </td>
                ))}

              </tr>
            ))
          ) : (
             <tr>
               <td colSpan={columns.length} className="px-6 py-8 text-center text-gray-500 italic">
                 No data rows extracted.
               </td>
             </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}