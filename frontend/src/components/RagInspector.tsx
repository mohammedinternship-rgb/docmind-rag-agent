import React from 'react';
import { Cpu, FileText, Hash, Layers, ShieldAlert, X } from 'lucide-react';
import type { ChatMessage, Citation } from '../types';

interface RagInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  activeMessage: ChatMessage | null;
  selectedChunkId: string | null;
  onSelectChunk: (chunkId: string) => void;
}

function highlightQueryTerms(text: string, query?: string): React.ReactNode {
  if (!query) return text;
  const words = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4)
    )
  );
  if (words.length === 0) return text;

  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark
        key={idx}
        className="rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-500/30 dark:text-amber-100"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const RagInspector: React.FC<RagInspectorProps> = ({
  isOpen,
  onClose,
  activeMessage,
  selectedChunkId,
  onSelectChunk,
}) => {
  if (!isOpen) return null;

  const citations = activeMessage?.citations || [];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/90">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              RAG &amp; Citation Inspector
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Under-the-hood vector retrieval
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          title="Close Inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {!activeMessage ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-950/60">
            <Layers className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              No retrieval inspected yet
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Ask a question or click any inline citation badge like{' '}
              <span className="font-mono text-indigo-600 dark:text-indigo-400">[file, p. 1]</span> to
              inspect the exact retrieved chunks, similarity scores, and chunk metadata.
            </p>
          </div>
        ) : (
          <>
            {activeMessage.threshold_short_circuit && (
              <div className="rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>Similarity Guardrail Triggered</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                  Best cosine distance was{' '}
                  <span className="font-mono font-semibold">
                    {activeMessage.best_distance ?? 'N/A'}
                  </span>{' '}
                  (threshold &le; 0.65). Short-circuited before calling the LLM to prevent
                  hallucination.
                </p>
              </div>
            )}

            {citations.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                No chunks were retrieved for this message.
              </div>
            ) : (
              citations.map((cite: Citation, idx: number) => {
                const isSelected = selectedChunkId === cite.chunk_id;
                const matchPct = Math.round(cite.similarity * 100);
                const approxTokens = Math.max(1, Math.ceil(cite.char_count / 4));
                const barColor =
                  matchPct >= 75
                    ? 'bg-emerald-500'
                    : matchPct >= 50
                      ? 'bg-amber-500'
                      : 'bg-rose-500';

                return (
                  <div
                    key={cite.chunk_id}
                    onClick={() => onSelectChunk(cite.chunk_id)}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      isSelected
                        ? 'border-indigo-500 bg-white shadow-md ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-slate-950'
                        : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                    }`}
                  >
                    {/* Top Metadata */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {cite.source}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {cite.file_type === 'pdf'
                          ? `Page ${cite.page}`
                          : `Section: ${cite.section}`}
                      </span>
                      <span>•</span>
                      <span>
                        {cite.char_count} chars (~{approxTokens} tokens)
                      </span>
                    </div>

                    {/* Similarity Score Bar */}
                    {!activeMessage.isExplanation && (
                      <div className="mt-2.5">
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            {matchPct}% Match
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            dist: {cite.distance.toFixed(3)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.max(4, matchPct)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Retrieved Passage */}
                    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800/80 dark:bg-slate-900/70 dark:text-slate-300">
                      {highlightQueryTerms(cite.text, activeMessage.queryForHighlight)}
                    </div>

                    {/* Chunk ID */}
                    <div className="mt-2 flex items-center gap-1 text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      <Hash className="h-3 w-3" />
                      <span className="truncate">Chunk ID: {cite.chunk_id}</span>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </aside>
  );
};
