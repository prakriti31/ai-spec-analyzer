import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, FileText, AlertCircle } from 'lucide-react';

export default function FileUploader({ title, files, setFiles }) {
  const onDrop = useCallback((acceptedFiles, fileRejections) => {
    if (fileRejections.length > 0) {
      alert("Invalid file type or too many files. Only .pdf, .csv, and .docx allowed (Max 5)."); // Replace with a Toast library like react-hot-toast later
    }
    const newFiles = [...files, ...acceptedFiles].slice(0, 5);
    setFiles(newFiles);
  }, [files, setFiles]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
    },
    maxFiles: 5
  });

  return (
    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
      <h3 className="font-semibold text-primary mb-4">{title}</h3>
      <div 
        {...getRootProps()} 
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${isDragActive ? 'border-accent bg-orange-50' : 'border-gray-300 hover:border-accent'}`}
      >
        <input {...getInputProps()} />
        <UploadCloud className="mx-auto h-10 w-10 text-gray-400 mb-2" />
        <p className="text-sm text-gray-600">Drag & drop files here, or click to select</p>
        <p className="text-xs text-gray-400 mt-1">Accepts .PDF, .CSV, .DOCX (Max 5)</p>
      </div>
      
      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {files.map((f, idx) => (
            <div key={idx} className="flex items-center space-x-2 text-sm text-gray-700 bg-gray-50 p-2 rounded border border-gray-100">
              <FileText className="h-4 w-4 text-accent" />
              <span className="truncate">{f.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}