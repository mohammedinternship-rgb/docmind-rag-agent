export interface DocItem {
  filename: string;
  file_type: 'pdf' | 'md' | 'txt' | string;
  chunk_count: number;
  page_count: number;
  total_chars: number;
}

export interface UploadJob {
  id: string;
  filename: string;
  status: 'chunking' | 'embedding' | 'ready' | 'error';
  error?: string;
}

export interface Citation {
  chunk_id: string;
  citation_label: string;
  source: string;
  page: number | string;
  section: string;
  file_type: string;
  text: string;
  similarity: number;
  distance: number;
  char_count: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  refused?: boolean;
  threshold_short_circuit?: boolean;
  best_distance?: number | null;
  followups?: string[];
  isExplanation?: boolean;
  explainedFilename?: string;
  queryForHighlight?: string;
  timestamp: number;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}

export interface HealthInfo {
  status: string;
  llm: {
    provider: string;
    model: string;
    configured: boolean;
  };
  document_count: number;
  chunk_count: number;
}
