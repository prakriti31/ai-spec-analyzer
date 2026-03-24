import React, { useState } from 'react';
import Navbar from './components/Navbar';
import FileUploader from './components/FileUploader';
import ComparisonTable from './components/ComparisonTable';
import Chatbox from './components/Chatbox';

export default function App() {
  const [specsFiles, setSpecsFiles] = useState([]);
  const [offersFiles, setOffersFiles] = useState([]);
  
  // New state variables for backend connection
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);

  // Replace your handleAnalyze function with this:
  const handleAnalyze = async () => {
    // NEW LOGIC: Only alert if BOTH are empty.
    if (specsFiles.length === 0 && offersFiles.length === 0) {
      alert("Please upload at least one document (Tech Spec OR Vendor Offer) to analyze.");
      return;
    }

    setIsAnalyzing(true);
    
    const formData = new FormData();
    // Safely append files only if they exist
    if (specsFiles.length > 0) {
      specsFiles.forEach(file => formData.append('specs', file));
    }
    if (offersFiles.length > 0) {
      offersFiles.forEach(file => formData.append('offers', file));
    }

    try {
      const response = await fetch('http://localhost:8000/api/analyze', {
        method: 'POST',
        body: formData,
      });
      
      const result = await response.json();
      
      if (result.status === 'success') {
        console.log("OLLAMA OUTPUT:", result.data);
        setAnalysisResult(result.data);
      } else {
        alert("Error from backend: " + result.detail);
      }
    } catch (error) {
      console.error("Failed to fetch:", error);
      alert("Could not connect to the backend. Is FastAPI running?");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      <Navbar />
      
      <main className="flex-grow p-8 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <FileUploader title="1. Upload Technical Specs" files={specsFiles} setFiles={setSpecsFiles} />
          <FileUploader title="2. Upload Vendor Offers" files={offersFiles} setFiles={setOffersFiles} />
        </div>

        <div className="flex justify-center mb-12">
          <button 
            onClick={handleAnalyze}
            disabled={isAnalyzing}
            className={`px-8 py-3 rounded-md shadow-md text-white font-bold text-lg transition-all ${
              isAnalyzing ? 'bg-gray-400 cursor-not-allowed' : 'bg-accent hover:bg-orange-600 hover:shadow-lg'
            }`}
          >
            {isAnalyzing ? 'Ollama is Analyzing...' : 'Run AI Analysis'}
          </button>
        </div>

        {/* Only show results if analysis is complete */}
        {/* Only show results if analysis is complete */}
        {analysisResult && (
          <div className="mb-12 animate-fade-in">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-primary">Analysis Results</h2>
              <button className="bg-primary hover:bg-gray-800 text-secondary px-4 py-2 rounded-md shadow-sm transition-colors font-medium">
                Export to PDF
              </button>
            </div>
            
            {/* The dynamically populated Comparison Table */}
            {/* The dynamically populated Comparison Table */}
            <ComparisonTable data={analysisResult} />

            {/* The Conclusion Block */}
            <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 mt-8">
              <h3 className="text-lg font-semibold text-primary mb-2">Conclusion</h3>
              <p className="text-gray-700 leading-relaxed">
                {analysisResult.conclusion}
              </p>
            </div>
          </div>
        )}
      </main>

      <Chatbox />
    </div>
  );
}