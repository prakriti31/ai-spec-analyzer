import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, FileText, X } from 'lucide-react';

export default function FileUploader({
  title,
  subtitle,
  files,
  setFiles,
  maxFiles = 10,
}) {
  const onDrop = useCallback(
    (acceptedFiles) => {
      // Merge, deduplicate by name, cap at maxFiles
      const combined = [...files, ...acceptedFiles];
      const unique   = combined.filter(
        (f, i, arr) => arr.findIndex(x => x.name === f.name) === i
      );
      setFiles(unique.slice(0, maxFiles));
    },
    [files, setFiles, maxFiles],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/csv':        ['.csv'],
      'text/plain':      ['.txt'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':       ['.xlsx'],
    },
    maxFiles,
  });

  const removeFile = (idx) => setFiles(files.filter((_, i) => i !== idx));

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
      {/* Header */}
      <div className="mb-4">
        <h3 className="font-bold text-gray-800 text-base">{title}</h3>
        {subtitle && (
          <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>
        )}
      </div>

      {/* Drop zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer
          transition-colors ${
            isDragActive
              ? 'border-orange-400 bg-orange-50'
              : 'border-gray-300 hover:border-orange-400 hover:bg-orange-50/30'
          }`}
      >
        <input {...getInputProps()} />
        <UploadCloud className="mx-auto h-10 w-10 text-gray-300 mb-2" />
        <p className="text-sm text-gray-500">
          Drag &amp; drop files, or click to browse
        </p>
        <p className="text-xs text-gray-400 mt-1">
          PDF, CSV, DOCX, TXT, XLSX — up to {maxFiles} files
        </p>
      </div>

      {/* File list */}
      {files.length > 0 && (
        <ul className="mt-4 space-y-2">
          {files.map((f, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between text-sm text-gray-700
                bg-gray-50 px-3 py-2 rounded-lg border border-gray-100"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-orange-500 flex-shrink-0" />
                <span className="truncate" title={f.name}>{f.name}</span>
              </div>
              <button
                onClick={() => removeFile(idx)}
                className="ml-2 text-gray-300 hover:text-red-500 transition-colors
                  flex-shrink-0"
                title="Remove file"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}