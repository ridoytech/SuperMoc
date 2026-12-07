'use client';

import React, { useRef, useState } from 'react';
import { CheckCircle2, FileText, UploadCloud, X } from 'lucide-react';

interface FileDropInputProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept?: string;
  placeholder?: string;
  hint?: string;
  compact?: boolean;
}

function formatBytes(bytes: number) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileDropInput({
  file,
  onFileChange,
  accept = '.md,.markdown,.txt,text/markdown,text/plain',
  placeholder = 'Choose .md file',
  hint = 'Click or drag & drop Markdown file',
  compact = false,
}: FileDropInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <label
      className={`drop ${file ? 'has-file' : ''} ${dragging ? 'dragging' : ''}`}
      style={{
        marginBottom: 0,
        padding: compact ? '9px 11px' : '12px 14px',
        gap: compact ? 10 : 12,
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const dropped = e.dataTransfer?.files?.[0] || null;
        if (dropped) onFileChange(dropped);
      }}
    >
      <div
        className="file-drop-ico"
        style={compact ? { width: 32, height: 32, borderRadius: 9 } : undefined}
      >
        {file ? (
          <CheckCircle2 size={compact ? 16 : 18} strokeWidth={2} />
        ) : dragging ? (
          <UploadCloud size={compact ? 16 : 18} strokeWidth={1.9} />
        ) : (
          <FileText size={compact ? 16 : 18} strokeWidth={1.8} />
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 13.5,
            fontWeight: 600,
            color: 'var(--fg)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {file ? file.name : placeholder}
        </div>
        <div
          style={{
            fontSize: 11.5,
            color: file ? 'var(--ok)' : 'var(--mut)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {file ? `${formatBytes(file.size)} · Ready to import` : hint}
        </div>
      </div>

      <span className="file-drop-pill">{file ? 'Change' : 'Browse'}</span>

      {file && (
        <button
          type="button"
          className="file-drop-clear"
          title="Remove file"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (inputRef.current) inputRef.current.value = '';
            onFileChange(null);
          }}
        >
          <X size={13} strokeWidth={2.2} />
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={(e) => onFileChange(e.target.files?.[0] || null)}
      />
    </label>
  );
}
