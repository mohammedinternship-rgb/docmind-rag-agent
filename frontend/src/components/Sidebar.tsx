import React, { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileCode2,
  FileText,
  Filter,
  Loader2,
  LogOut,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import type { AuthUser, DocItem, UploadJob } from '../types';

interface SidebarProps {
  documents: DocItem[];
  uploadJobs: UploadJob[];
  explainOnUpload: boolean;
  onToggleExplainOnUpload: () => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onExplainFile: (filename: string) => void;
  onDeleteFile: (filename: string) => void;
  activeFilter: string | null;
  onSelectFilter: (filename: string | null) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  explainingFilename: string | null;
  user: AuthUser;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  documents,
  uploadJobs,
  explainOnUpload,
  onToggleExplainOnUpload,
  onUploadFiles,
  onExplainFile,
  onDeleteFile,
  activeFilter,
  onSelectFilter,
  darkMode,
  onToggleDarkMode,
  explainingFilename,
  user,
  onLogout,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const renderFileIcon = (fileType: string) => {
    if (fileType === 'pdf') {
      return <FileText className="h-4 w-4 text-rose-500 shrink-0" />;
    }
    if (fileType === 'md') {
      return <FileCode2 className="h-4 w-4 text-indigo-500 shrink-0" />;
    }
    return <FileText className="h-4 w-4 text-emerald-500 shrink-0" />;
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/80">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              DocMind RAG
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Personal Docs &amp; Explainer
            </p>
          </div>
        </div>
        <button
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Upload Dropzone */}
      <div className="p-4 pb-3">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`group cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-all ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
              : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:border-indigo-500/70 dark:hover:bg-slate-900'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.md,.txt"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 transition group-hover:scale-105 dark:bg-indigo-950/60 dark:text-indigo-400">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
            Drop study notes or click to upload
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
            Supports .pdf, .md, .txt
          </p>
        </div>

        {/* Explain on Upload Toggle */}
        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Explain on Upload
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={explainOnUpload}
            onClick={onToggleExplainOnUpload}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              explainOnUpload ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                explainOnUpload ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Active Upload Jobs */}
        {uploadJobs.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {uploadJobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
              >
                <span className="truncate font-medium text-slate-700 dark:text-slate-300 max-w-[130px]">
                  {job.filename}
                </span>
                {job.status === 'chunking' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    Chunking...
                  </span>
                )}
                {job.status === 'embedding' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    Embedding...
                  </span>
                )}
                {job.status === 'ready' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    Ready
                  </span>
                )}
                {job.status === 'error' && (
                  <span
                    title={job.error}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                  >
                    <XCircle className="h-2.5 w-2.5" />
                    Error
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Knowledge Base Header */}
      <div className="flex items-center justify-between px-4 pb-2 pt-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Knowledge Base ({documents.length})
        </span>
        {activeFilter && (
          <button
            onClick={() => onSelectFilter(null)}
            className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Clear filter
          </button>
        )}
      </div>

      {/* Document List */}
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-4">
        {documents.length === 0 ? (
          <div className="rounded-xl border border-slate-200/70 bg-white/60 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
            No documents indexed yet. Upload a PDF, Markdown, or text file to begin.
          </div>
        ) : (
          documents.map((doc) => {
            const isFiltered = activeFilter === doc.filename;
            const isExplaining = explainingFilename === doc.filename;
            return (
              <div
                key={doc.filename}
                className={`group rounded-xl border p-3 transition ${
                  isFiltered
                    ? 'border-indigo-400 bg-indigo-50/60 dark:border-indigo-500/70 dark:bg-indigo-950/30'
                    : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {renderFileIcon(doc.file_type)}
                    <div className="min-w-0">
                      <p
                        title={doc.filename}
                        className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100"
                      >
                        {doc.filename}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.file_type === 'pdf'
                          ? `${doc.page_count} ${doc.page_count === 1 ? 'page' : 'pages'}`
                          : `${doc.page_count} ${doc.page_count === 1 ? 'section' : 'sections'}`}{' '}
                        • {doc.chunk_count} {doc.chunk_count === 1 ? 'chunk' : 'chunks'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                    Ready
                  </span>
                </div>

                {/* Quick Actions */}
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    onClick={() => onExplainFile(doc.filename)}
                    disabled={isExplaining}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                  >
                    {isExplaining ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    {isExplaining ? 'Explaining...' : 'Explain File'}
                  </button>

                  <button
                    onClick={() => onSelectFilter(isFiltered ? null : doc.filename)}
                    title={isFiltered ? 'Searching only this file (click to clear)' : 'Filter Q&A to this file'}
                    className={`rounded-lg p-1.5 transition ${
                      isFiltered
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                  </button>

                  <button
                    onClick={() => onDeleteFile(doc.filename)}
                    title="Delete document"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* User Footer & Sign Out */}
      <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
          </div>
          <button
            onClick={onLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
