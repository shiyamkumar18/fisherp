import React, { useState, useRef } from 'react';
import { UploadCloud, FileText, X, Film, Music } from 'lucide-react';
import clsx from 'clsx';

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
const SUPPORTED_TYPES = [
  'image/png', 'image/jpeg', 'application/pdf', 'text/csv', 
  'application/zip', 'application/json', 'text/plain', 
  'video/mp4', 'audio/mpeg', 'audio/mp3'
];

export function AttachmentUploader({ files, setFiles }) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const validateAndAddFile = (file) => {
    if (!SUPPORTED_TYPES.includes(file.type) && !file.name.toLowerCase().endsWith('.log')) {
      alert(`Unsupported file type: ${file.name}`);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      alert(`File size exceeds 25MB limit: ${file.name}`);
      return;
    }

    const fileId = crypto.randomUUID();
    const newFile = {
      id: fileId,
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'selected',
      nativeFile: file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    };

    setFiles(prev => [...prev, newFile]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      Array.from(e.dataTransfer.files).forEach(validateAndAddFile);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      Array.from(e.target.files).forEach(validateAndAddFile);
    }
  };

  const removeFile = (id) => {
    setFiles(prev => {
      const file = prev.find(f => f.id === id);
      if (file && file.previewUrl) {
        URL.revokeObjectURL(file.previewUrl);
      }
      return prev.filter(f => f.id !== id);
    });
  };

  const getFileIcon = (type, name) => {
    if (type.startsWith('image/')) return null;
    if (type.startsWith('video/')) return <Film className="w-5 h-5 text-adminAccentStrong" />;
    if (type.startsWith('audio/')) return <Music className="w-5 h-5 text-sky-400" />;
    if (name.endsWith('.log') || type === 'text/plain') return <FileText className="w-5 h-5 text-amber-400" />;
    return <FileText className="w-5 h-5 text-adminMuted" />;
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = 1;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-3">
      <label className="text-[11px] font-semibold text-adminMuted uppercase tracking-wider flex items-center gap-1.5">
        <UploadCloud size={14} /> Attachment Workspace
      </label>

      {/* Drag Zone */}
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Select support attachment files"
        className={clsx(
          "w-full h-32 border-2 border-dashed rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-all bg-white/[0.01]",
          dragActive 
            ? "border-indigo-500 bg-adminAccentStrong/[0.03]" 
            : "border-adminBorder hover:border-adminBorder hover:bg-adminCard"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileChange}
          aria-label="Select support attachment files"
          accept=".png,.jpg,.jpeg,.pdf,.csv,.zip,.json,.log,.mp4,.mp3"
        />
        <UploadCloud className="w-8 h-8 text-adminMuted" />
        <div className="text-center">
          <p className="text-xs font-medium text-adminText">
            Drag & drop files here, or <span className="text-adminAccentStrong hover:underline">browse</span>
          </p>
          <p className="text-[10px] text-adminMuted mt-1">
            PNG, JPG, PDF, CSV, ZIP, JSON, LOG, MP4, MP3 (Max 25MB)
          </p>
          <p className="text-[10px] text-amber-400 mt-1">
            Files stay local and are not uploaded or attached to the support ticket.
          </p>
        </div>
      </div>

      {/* Uploaded Files Grid */}
      {files.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          {files.map((file) => (
            <div 
              key={file.id} 
              className="flex items-center gap-3 p-3 bg-adminCard border border-adminBorder rounded-xl hover:border-adminBorder transition-all group"
            >
              {/* Thumbnail / Icon */}
              <div className="w-10 h-10 rounded-lg bg-adminInput border border-adminBorder overflow-hidden flex items-center justify-center shrink-0">
                {file.previewUrl ? (
                  <img src={file.previewUrl} alt={file.name} className="w-full h-full object-cover" />
                ) : (
                  getFileIcon(file.type, file.name)
                )}
              </div>

              {/* Progress and Details */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-adminText truncate">{file.name}</p>
                  <button 
                    type="button" 
                    onClick={(e) => { e.stopPropagation(); removeFile(file.id); }}
                    aria-label={`Remove ${file.name}`}
                    className="text-adminMuted hover:text-adminText p-0.5 rounded transition-colors"
                  >
                    <X size={12} />
                  </button>
                </div>
                
                <p className="text-[10px] text-adminMuted flex items-center gap-2">
                  <span>{formatSize(file.size)}</span>
                  <span className="text-amber-400">Selected locally; not uploaded</span>
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
