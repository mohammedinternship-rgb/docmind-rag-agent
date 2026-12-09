import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  AlertTriangle,
  Bot,
  FileSearch,
  Loader2,
  Menu,
  PanelRight,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import type { ChatMessage, Citation, DocItem, HealthInfo } from '../types';

interface ChatPanelProps {
  messages: ChatMessage[];
  documents: DocItem[];
  activeFilter: string | null;
  isLoading: boolean;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenMobileSidebar: () => void;
  onSendMessage: (question: string) => void;
  onExplainFile: (filename: string) => void;
  onClickCitation: (message: ChatMessage, citationLabel: string) => void;
  health: HealthInfo | null;
}

const CITATION_REGEX = /\[([^\]\n]+?,\s*(?:p\.\s*[^\]\n]+?|Section:\s*[^\]\n]+?))\]/g;

function preprocessCitations(markdown: string): string {
  return markdown.replace(CITATION_REGEX, (fullMatch, inner) => {
    const encoded = encodeURIComponent(fullMatch);
    return `[${inner}](#cite-${encoded})`;
  });
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  documents,
  activeFilter,
  isLoading,
  inspectorOpen,
  onToggleInspector,
  onOpenMobileSidebar,
  onSendMessage,
  onExplainFile,
  onClickCitation,
  health,
}) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const sampleDoc = useMemo(
    () => documents.find((d) => d.filename === 'sample_study_notes.md') || documents[0],
    [documents]
  );

  const quickQuestions = [
    'What is backpropagation and how does Gradient Descent use it?',
    'Explain the 3 core stages of a RAG pipeline.',
    'What is the difference between cosine similarity 1.0 and 0.0?',
  ];

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-slate-950">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onOpenMobileSidebar}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            title="Open Knowledge Base"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <FileSearch className="h-3.5 w-3.5 text-indigo-500" />
              {activeFilter ? (
                <span className="truncate max-w-[200px]">Scoped: {activeFilter}</span>
              ) : (
                <span>Searching all {documents.length} docs</span>
              )}
            </span>
            {health && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  health.llm.configured
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health.llm.configured ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {health.llm.configured
                  ? `${health.llm.model}`
                  : 'Set API key in backend/.env'}
              </span>
            )}
          </div>
        </div>

        <button
          onClick={onToggleInspector}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            inspectorOpen
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
          <span>Inspect RAG</span>
        </button>
      </header>

      {/* API Key Warning Banner if not configured */}
      {health && !health.llm.configured && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            No LLM API key detected. Copy <code className="font-semibold">backend/.env.example</code> to{' '}
            <code className="font-semibold">backend/.env</code> and add{' '}
            <code className="font-semibold">GEMINI_API_KEY</code> or{' '}
            <code className="font-semibold">OPENAI_API_KEY</code>.
          </span>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {messages.length === 0 ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <Bot className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Ask your study notes anything
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                Every answer is strictly grounded in your uploaded documents with exact page &amp; section
                citations. If it&apos;s not in your files, I won&apos;t guess.
              </p>

              {sampleDoc && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => onExplainFile(sampleDoc.filename)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Explain {sampleDoc.filename}
                  </button>
                </div>
              )}

              <div className="mt-6 grid gap-2 sm:grid-cols-3 text-left">
                {quickQuestions.map((q) => (
                  <button
                    key={q}
                    onClick={() => onSendMessage(q)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="flex max-w-[85%] items-start gap-2.5 rounded-2xl bg-indigo-600 px-4 py-3 text-sm text-white shadow-sm">
                      <User className="mt-0.5 h-4 w-4 shrink-0 opacity-80" />
                      <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    </div>
                  </div>
                );
              }

              const processedMarkdown = preprocessCitations(msg.content);

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:text-indigo-400">
                    {msg.isExplanation ? (
                      <Sparkles className="h-4 w-4" />
                    ) : (
                      <Bot className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    {/* Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.isExplanation && msg.explainedFilename && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          <Sparkles className="h-3 w-3" />
                          Document Breakdown • {msg.explainedFilename}
                        </span>
                      )}

                      {msg.refused && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                          <ShieldAlert className="h-3 w-3" />
                          Not Found in Sources — Refused to Guess
                        </span>
                      )}
                    </div>

                    {/* Answer Body */}
                    <div className="prose prose-sm prose-slate max-w-none dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight prose-p:leading-relaxed prose-li:leading-relaxed">
                      <ReactMarkdown
                        components={{
                          a: ({ href, children }) => {
                            if (href && href.startsWith('#cite-')) {
                              const decodedLabel = decodeURIComponent(href.slice('#cite-'.length));
                              return (
                                <button
                                  type="button"
                                  onClick={() => onClickCitation(msg, decodedLabel)}
                                  className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900"
                                >
                                  {children}
                                </button>
                              );
                            }
                            return (
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-600 underline dark:text-indigo-400"
                              >
                                {children}
                              </a>
                            );
                          },
                        }}
                      >
                        {processedMarkdown}
                      </ReactMarkdown>
                    </div>

                    {/* Citations Footer */}
                    {msg.citations && msg.citations.length > 0 && !msg.refused && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          Sources:
                        </span>
                        {msg.citations.slice(0, 4).map((cite: Citation) => (
                          <button
                            key={cite.chunk_id}
                            onClick={() => onClickCitation(msg, cite.citation_label)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-indigo-700 dark:hover:text-indigo-300"
                          >
                            <span>{cite.citation_label.replace(/^\[|\]$/g, '')}</span>
                            {!msg.isExplanation && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                                {Math.round(cite.similarity * 100)}%
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Suggested Follow-up / Study Question Pills */}
                    {msg.followups && msg.followups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.followups.map((q) => (
                          <button
                            key={q}
                            onClick={() => onSendMessage(q)}
                            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50/60 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isLoading && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:text-indigo-400">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Searching vector store &amp; grounding answer...
              </span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input Area */}
      <div className="border-t border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/90 sm:px-6">
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-end gap-2">
          <div className="relative flex-1">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                activeFilter
                  ? `Ask a question about ${activeFilter}...`
                  : 'Ask a question about your uploaded documents...'
              }
              className="max-h-36 w-full resize-none rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-2.5 pr-12 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            title="Send question"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </main>
  );
};
