import { useCallback, useEffect, useState } from 'react';
import {
  askQuestion,
  deleteDocument,
  explainDocument,
  fetchCurrentUser,
  fetchDocuments,
  fetchHealth,
  logout,
  uploadDocument,
} from './api';
import { ChatPanel } from './components/ChatPanel';
import { LoginPage } from './components/LoginPage';
import { RagInspector } from './components/RagInspector';
import { Sidebar } from './components/Sidebar';
import type { AuthUser, ChatMessage, DocItem, HealthInfo, UploadJob } from './types';

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('docmind-dark-mode');
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [authToken, setAuthToken] = useState<string | null>(() =>
    localStorage.getItem('docmind-auth-token')
  );
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(localStorage.getItem('docmind-auth-token'))
  );

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [explainOnUpload, setExplainOnUpload] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [explainingFilename, setExplainingFilename] = useState<string | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [inspectedMessageId, setInspectedMessageId] = useState<string | null>(null);
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('docmind-dark-mode', String(darkMode));
  }, [darkMode]);

  const refreshData = useCallback(async () => {
    try {
      const [h, d] = await Promise.all([fetchHealth(), fetchDocuments()]);
      setHealth(h);
      setDocuments(d.documents);
    } catch {
      // Backend might still be starting up
    }
  }, []);

  useEffect(() => {
    if (!authToken) {
      setAuthChecking(false);
      setCurrentUser(null);
      return;
    }
    let cancelled = false;
    fetchCurrentUser(authToken)
      .then((res) => {
        if (!cancelled) {
          setCurrentUser(res.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem('docmind-auth-token');
          setAuthToken(null);
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const handleAuthSuccess = useCallback((token: string, user: AuthUser) => {
    localStorage.setItem('docmind-auth-token', token);
    setAuthToken(token);
    setCurrentUser(user);
  }, []);

  const handleLogout = useCallback(async () => {
    if (authToken) {
      try {
        await logout(authToken);
      } catch {
        // ignore logout network errors
      }
    }
    localStorage.removeItem('docmind-auth-token');
    setAuthToken(null);
    setCurrentUser(null);
    setMessages([]);
  }, [authToken]);

  useEffect(() => {
    if (currentUser) {
      refreshData();
    }
  }, [currentUser, refreshData]);

  const handleExplainFile = useCallback(async (filename: string) => {
    setExplainingFilename(filename);
    setMobileSidebarOpen(false);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: `Explain ${filename}`,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await explainDocument(filename);
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.explanation,
        citations: res.citations,
        followups: res.suggested_questions,
        isExplanation: true,
        explainedFilename: res.filename,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setInspectedMessageId(assistantMsg.id);
      if (res.citations.length > 0) {
        setSelectedChunkId(res.citations[0].chunk_id);
      }
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `**Error:** ${err instanceof Error ? err.message : 'Failed to explain document.'}`,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setExplainingFilename(null);
      setIsLoading(false);
    }
  }, []);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      for (const file of files) {
        const jobId = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setUploadJobs((prev) => [...prev, { id: jobId, filename: file.name, status: 'chunking' }]);

        // Smooth visual transition from Chunking... -> Embedding...
        const embedTimer = setTimeout(() => {
          setUploadJobs((prev) =>
            prev.map((j) => (j.id === jobId && j.status === 'chunking' ? { ...j, status: 'embedding' } : j))
          );
        }, 450);

        try {
          const res = await uploadDocument(file);
          clearTimeout(embedTimer);
          setUploadJobs((prev) =>
            prev.map((j) => (j.id === jobId ? { ...j, status: 'ready' } : j))
          );
          await refreshData();

          if (explainOnUpload) {
            await handleExplainFile(res.document.filename);
          }

          setTimeout(() => {
            setUploadJobs((prev) => prev.filter((j) => j.id !== jobId));
          }, 2500);
        } catch (err) {
          clearTimeout(embedTimer);
          const errText = err instanceof Error ? err.message : 'Upload failed';
          setUploadJobs((prev) =>
            prev.map((j) => (j.id === jobId ? { ...j, status: 'error', error: errText } : j))
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `upload-err-${Date.now()}`,
              role: 'assistant',
              content: `**Upload Error (${file.name}):** ${errText}`,
              timestamp: Date.now(),
            },
          ]);
          setTimeout(() => {
            setUploadJobs((prev) => prev.filter((j) => j.id !== jobId));
          }, 5000);
        }
      }
    },
    [explainOnUpload, handleExplainFile, refreshData]
  );

  const handleDeleteFile = useCallback(
    async (filename: string) => {
      try {
        await deleteDocument(filename);
        if (activeFilter === filename) {
          setActiveFilter(null);
        }
        await refreshData();
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `del-err-${Date.now()}`,
            role: 'assistant',
            content: `**Delete Error:** ${err instanceof Error ? err.message : 'Could not delete file.'}`,
            timestamp: Date.now(),
          },
        ]);
      }
    },
    [activeFilter, refreshData]
  );

  const handleSendMessage = useCallback(
    async (question: string) => {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: question,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        const res = await askQuestion(question, activeFilter);
        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          citations: res.citations,
          refused: res.refused,
          threshold_short_circuit: res.threshold_short_circuit,
          best_distance: res.best_distance,
          followups: res.followups,
          queryForHighlight: question,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setInspectedMessageId(assistantMsg.id);
        if (res.citations.length > 0) {
          setSelectedChunkId(res.citations[0].chunk_id);
        }
      } catch (err) {
        const errMsg: ChatMessage = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `**Error:** ${err instanceof Error ? err.message : 'Failed to get answer.'}`,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [activeFilter]
  );

  const handleClickCitation = useCallback((message: ChatMessage, citationLabel: string) => {
    setInspectedMessageId(message.id);
    setInspectorOpen(true);

    const citations = message.citations || [];
    const normalizedTarget = citationLabel.toLowerCase().trim();
    const matched =
      citations.find((c) => c.citation_label.toLowerCase() === normalizedTarget) ||
      citations.find((c) => normalizedTarget.includes(c.source.toLowerCase())) ||
      citations[0];

    if (matched) {
      setSelectedChunkId(matched.chunk_id);
    }
  }, []);

  const inspectedMessage =
    messages.find((m) => m.id === inspectedMessageId) ||
    [...messages].reverse().find((m) => m.role === 'assistant' && m.citations && m.citations.length > 0) ||
    null;

  if (authChecking) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Loading workspace...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <div className="hidden w-80 shrink-0 lg:block">
        <Sidebar
          documents={documents}
          uploadJobs={uploadJobs}
          explainOnUpload={explainOnUpload}
          onToggleExplainOnUpload={() => setExplainOnUpload((v) => !v)}
          onUploadFiles={handleUploadFiles}
          onExplainFile={handleExplainFile}
          onDeleteFile={handleDeleteFile}
          activeFilter={activeFilter}
          onSelectFilter={setActiveFilter}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((v) => !v)}
          explainingFilename={explainingFilename}
          user={currentUser}
          onLogout={handleLogout}
        />
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-50 w-80 max-w-[85vw]">
            <Sidebar
              documents={documents}
              uploadJobs={uploadJobs}
              explainOnUpload={explainOnUpload}
              onToggleExplainOnUpload={() => setExplainOnUpload((v) => !v)}
              onUploadFiles={handleUploadFiles}
              onExplainFile={handleExplainFile}
              onDeleteFile={handleDeleteFile}
              activeFilter={activeFilter}
              onSelectFilter={setActiveFilter}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((v) => !v)}
              explainingFilename={explainingFilename}
              user={currentUser}
              onLogout={handleLogout}
            />
          </div>
        </div>
      )}

      {/* Center Chat & Explainer Panel */}
      <ChatPanel
        messages={messages}
        documents={documents}
        activeFilter={activeFilter}
        isLoading={isLoading}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onSendMessage={handleSendMessage}
        onExplainFile={handleExplainFile}
        onClickCitation={handleClickCitation}
        health={health}
      />

      {/* Desktop Right Inspector Drawer */}
      {inspectorOpen && (
        <div className="hidden w-96 shrink-0 xl:block">
          <RagInspector
            isOpen={inspectorOpen}
            onClose={() => setInspectorOpen(false)}
            activeMessage={inspectedMessage}
            selectedChunkId={selectedChunkId}
            onSelectChunk={setSelectedChunkId}
          />
        </div>
      )}

      {/* Tablet/Mobile Inspector Drawer */}
      {inspectorOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setInspectorOpen(false)}
          />
          <div className="relative z-50 w-96 max-w-[90vw]">
            <RagInspector
              isOpen={inspectorOpen}
              onClose={() => setInspectorOpen(false)}
              activeMessage={inspectedMessage}
              selectedChunkId={selectedChunkId}
              onSelectChunk={setSelectedChunkId}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
