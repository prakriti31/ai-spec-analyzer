import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, FileText, FileSpreadsheet, X, CheckCircle2 } from 'lucide-react';

// ── File-type metadata ─────────────────────────────────────────────────
const EXT_META = {
  pdf:  { label: 'PDF',  color: 'text-red-500',    bg: 'bg-red-50'    },
  csv:  { label: 'CSV',  color: 'text-emerald-600', bg: 'bg-emerald-50'},
  xlsx: { label: 'XLSX', color: 'text-emerald-600', bg: 'bg-emerald-50'},
  docx: { label: 'DOCX', color: 'text-blue-600',   bg: 'bg-blue-50'   },
  txt:  { label: 'TXT',  color: 'text-slate-500',   bg: 'bg-slate-100' },
};

function ExtBadge({ name }) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const m   = EXT_META[ext] || { label: ext.toUpperCase(), color: 'text-slate-400', bg: 'bg-slate-100' };
  return (
    <span className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded
      ${m.bg} ${m.color} leading-none`}>
      {m.label}
    </span>
  );
}

function fmtBytes(b) {
  if (b < 1024)           return `${b} B`;
  if (b < 1024 * 1024)    return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

// ── Accent themes ──────────────────────────────────────────────────────
const THEMES = {
  orange: {
    strip:      'bg-gradient-to-r from-orange-500 to-amber-500',
    iconBg:     'bg-orange-50',
    iconColor:  'text-orange-400',
    zoneBorder: 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/30',
    zoneDrag:   'drag-active border-orange-400 bg-orange-50/50',
    countBadge: 'bg-orange-100 text-orange-700 border border-orange-200',
  },
  blue: {
    strip:      'bg-gradient-to-r from-blue-600 to-indigo-600',
    iconBg:     'bg-blue-50',
    iconColor:  'text-blue-500',
    zoneBorder: 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/30',
    zoneDrag:   'border-blue-400 bg-blue-50/50 shadow-blue-100',
    countBadge: 'bg-blue-100 text-blue-700 border border-blue-200',
  },
};

// ── Component ──────────────────────────────────────────────────────────
export default function FileUploader({
  title,
  subtitle,
  accent = 'orange',
  files,
  setFiles,
  maxFiles = 10,
}) {
  const theme = THEMES[accent] || THEMES.orange;

  const onDrop = useCallback(
    (accepted) => {
      const merged = [...files, ...accepted];
      const unique  = merged.filter((f, i, a) => a.findIndex(x => x.name === f.name) === i);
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

  const remove = (idx) => setFiles(files.filter((_, i) => i !== idx));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm
      overflow-hidden flex flex-col transition-shadow hover:shadow-md">

      {/* Colored top strip */}
      <div className={`h-1 w-full ${theme.strip}`} />

      <div className="p-5 flex flex-col gap-4 flex-1">

        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-800 text-[15px] leading-tight">{title}</h3>
            {subtitle && (
              <p className="text-[12px] text-slate-400 mt-1 leading-snug">{subtitle}</p>
            )}
          </div>
          {files.length > 0 && (
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${theme.countBadge}`}>
              {files.length}/{maxFiles}
            </span>
          )}
        </div>

        {/* Drop zone */}
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer
            transition-all select-none
            ${isDragActive ? theme.zoneDrag : theme.zoneBorder}`}
        >
          <input {...getInputProps()} />
          <div className={`mx-auto w-11 h-11 rounded-xl ${theme.iconBg}
            flex items-center justify-center mb-3 transition-transform
            ${isDragActive ? 'scale-110' : ''}`}>
            <UploadCloud className={`w-5 h-5 ${theme.iconColor}`} />
          </div>
          <p className="text-[13px] font-semibold text-slate-600">
            {isDragActive ? 'Release to upload…' : 'Drag & drop files here'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">or <span className="underline underline-offset-2">click to browse</span></p>
          <div className="flex justify-center flex-wrap gap-1 mt-3">
            {['PDF', 'CSV', 'XLSX', 'DOCX', 'TXT'].map(ext => (
              <span key={ext} className="px-1.5 py-0.5 rounded bg-slate-100
                text-slate-400 text-[10px] font-semibold tracking-wide">
                {ext}
              </span>
            ))}
          </div>
        </div>

        {/* File list */}
        {files.length > 0 ? (
          <ul className="space-y-1.5">
            {files.map((f, idx) => (
              <li key={idx}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg
                  bg-slate-50 border border-slate-100 group transition-colors
                  hover:bg-white hover:border-slate-200">
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-medium text-slate-700 truncate" title={f.name}>
                    {f.name}
                  </p>
                  <p className="text-[10px] text-slate-400">{fmtBytes(f.size)}</p>
                </div>
                <ExtBadge name={f.name} />
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 group-hover:hidden" />
                <button
                  onClick={(e) => { e.stopPropagation(); remove(idx); }}
                  className="hidden group-hover:flex w-5 h-5 items-center justify-center
                    rounded-full bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600
                    transition-colors shrink-0"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-center text-[11px] text-slate-300 py-1 select-none">
            No files uploaded yet
          </p>
        )}

      </div>
    </div>
  );
}
