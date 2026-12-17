import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, FileText, FileArchive, X, AlertCircle } from 'lucide-react';

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function FileDropzone({
  id,
  label,
  helperText,
  accept,
  allowedExtensions = [],
  multiple = false,
  files = [],
  onFilesSelected,
  onRemoveFile,
  variant = 'document',
  maxSizeMb = 25,
}) {
  const [errorMsg, setErrorMsg] = useState('');

  const validateAndEmit = useCallback(
    (incoming) => {
      setErrorMsg('');
      if (!incoming || incoming.length === 0) return;

      const valid = [];
      const rejected = [];

      incoming.forEach((file) => {
        const ext = `.${file.name.split('.').pop()?.toLowerCase()}`;
        const extOk =
          allowedExtensions.length === 0 || allowedExtensions.includes(ext);
        const sizeOk = file.size <= maxSizeMb * 1024 * 1024;

        if (!extOk) {
          rejected.push(`${file.name} (unsupported format)`);
        } else if (!sizeOk) {
          rejected.push(`${file.name} (exceeds ${maxSizeMb} MB)`);
        } else {
          valid.push(file);
        }
      });

      if (rejected.length > 0) {
        setErrorMsg(`Skipped: ${rejected.slice(0, 5).join(', ')}${rejected.length > 5 ? ` (+${rejected.length - 5} more)` : ''}`);
      }

      if (valid.length > 0) {
        onFilesSelected(multiple ? valid : [valid[0]]);
      }
    },
    [allowedExtensions, maxSizeMb, multiple, onFilesSelected]
  );

  const onDrop = useCallback(
    (acceptedFiles, fileRejections) => {
      if (fileRejections?.length) {
        const names = fileRejections.map((r) => r.file.name).slice(0, 4).join(', ');
        setErrorMsg(`Rejected: ${names}`);
      }
      validateAndEmit(acceptedFiles);
    },
    [validateAndEmit]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple,
    noKeyboard: false,
  });

  const Icon = variant === 'zip' ? FileArchive : FileText;

  return (
    <div className="space-y-3">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </label>
      )}

      <div
        {...getRootProps()}
        className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
          isDragActive
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
            : 'border-slate-300 bg-slate-50/50 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-indigo-500'
        }`}
      >
        <input
          {...getInputProps({ id, accept })}
        />
        <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200 transition-transform group-hover:scale-105 dark:bg-slate-800 dark:text-indigo-400 dark:ring-slate-700">
          <UploadCloud className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
          <span className="text-indigo-600 dark:text-indigo-400">Click to upload</span> or drag and drop
        </p>
        {helperText && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {files.length > 0 && (
        <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {files.slice(0, 100).map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${index}`}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                    {file.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatBytes(file.size)}
                  </p>
                </div>
              </div>
              {onRemoveFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFile(index);
                  }}
                  aria-label={`Remove ${file.name}`}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
          {files.length > 100 && (
            <li className="px-3.5 py-2 text-center text-xs text-slate-500">
              +{files.length - 100} additional files queued
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
