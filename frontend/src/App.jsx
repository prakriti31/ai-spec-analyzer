import React, { useState } from 'react';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import ComparisonTable from './components/ComparisonTable';

const MAX_FILES = 5;

export default function App() {
  const [specsFiles, setSpecsFiles]     = useState([]);
  const [offersFiles, setOffersFiles]   = useState([]);
  const [isAnalyzing, setIsAnalyzing]   = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [error, setError]               = useState(null);
  const [stage, setStage]               = useState('');

  // ── File → Base64 ──────────────────────────────────────────────────────
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload  = () =>
        resolve({ name: file.name, content: reader.result.split(',')[1] });
      reader.onerror = (err) => reject(err);
    });

  // ── Analysis Handler ───────────────────────────────────────────────────
  const handleAnalyze = async () => {
    if (specsFiles.length === 0 && offersFiles.length === 0) {
      setError('Please upload at least one file.');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);
    setError(null);
    setStage('Encoding files…');

    try {
      const specsData  = await Promise.all(specsFiles.map(fileToBase64));
      const offersData = await Promise.all(offersFiles.map(fileToBase64));

      setStage('Sending to Llama 3 (70B) — extraction in progress…');

      const response = await fetch('http://localhost:8000/api/analyze', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ specs: specsData, offers: offersData }),
      });

      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(detail?.detail || `HTTP ${response.status}`);
      }

      setStage('Building comparison table…');
      const result = await response.json();

      if (result.status === 'success') {
        setAnalysisResult(result.data);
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

  const canAnalyze = (specsFiles.length > 0 || offersFiles.length > 0) && !isAnalyzing;

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow p-8 max-w-7xl mx-auto w-full">

        {/* Upload panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <FileUploader
            title="Technical Specifications"
            accept=".csv,.pdf,.docx,.txt,.xlsx"
            maxFiles={MAX_FILES}
            files={specsFiles}
            setFiles={setSpecsFiles}
          />
          <FileUploader
            title="Vendor Offers"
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
            className={`px-10 py-4 rounded-lg shadow-xl text-white font-bold text-lg transition-all ${
              isAnalyzing
                ? 'bg-gray-400 cursor-wait animate-pulse'
                : canAnalyze
                  ? 'bg-orange-500 hover:bg-orange-600 active:scale-95'
                  : 'bg-gray-300 cursor-not-allowed'
            }`}
          >
            {isAnalyzing ? '⚙️  Auditing…' : '📊 Generate Auditor Table'}
          </button>

          {isAnalyzing && stage && (
            <p className="text-sm text-gray-500 animate-pulse">{stage}</p>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-8 bg-red-50 border border-red-200 text-red-700 rounded-xl px-6 py-4">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Results */}
        {analysisResult && (
          <div className="animate-in fade-in duration-700 space-y-8">

            {/* Stats strip */}
            <div className="flex gap-6 flex-wrap">
              <StatBadge
                label="Parameters"
                value={analysisResult.rows?.length ?? 0}
                color="orange"
              />
              <StatBadge
                label="Documents"
                value={(analysisResult.columns?.length ?? 2) - 2}
                color="blue"
              />
              <StatBadge
                label="Columns"
                value={analysisResult.columns?.length ?? 0}
                color="green"
              />
            </div>

            {/* Comparison table */}
            <ComparisonTable data={analysisResult} />

            {/* Conclusion */}
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100">
              <h3 className="text-xl font-bold text-gray-800 mb-4">
                🔍 Auditor Conclusion
              </h3>
              <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                {analysisResult.conclusion}
              </p>
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

// ── Small helper component ─────────────────────────────────────────────
function StatBadge({ label, value, color }) {
  const colors = {
    orange: 'bg-orange-50 border-orange-200 text-orange-700',
    blue:   'bg-blue-50  border-blue-200  text-blue-700',
    green:  'bg-green-50 border-green-200 text-green-700',
  };
  return (
    <div className={`border rounded-lg px-5 py-3 ${colors[color]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium uppercase tracking-wide">{label}</p>
    </div>
  );
}