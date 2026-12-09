import type { AuthUser, Citation, DocItem, HealthInfo } from './types';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function login(
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

export async function register(
  name: string,
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

export async function fetchCurrentUser(token: string): Promise<{ user: AuthUser }> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return handleResponse<{ user: AuthUser }>(res);
}

export async function logout(token: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchHealth(): Promise<HealthInfo> {
  const res = await fetch('/api/health');
  return handleResponse<HealthInfo>(res);
}

export async function fetchDocuments(): Promise<{ documents: DocItem[] }> {
  const res = await fetch('/api/documents');
  return handleResponse<{ documents: DocItem[] }>(res);
}

export async function uploadDocument(file: File): Promise<{ status: string; document: DocItem }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/documents/upload', {
    method: 'POST',
    body: formData,
  });
  return handleResponse<{ status: string; document: DocItem }>(res);
}

export async function deleteDocument(filename: string): Promise<{ status: string; filename: string }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
  });
  return handleResponse<{ status: string; filename: string }>(res);
}

export async function explainDocument(filename: string): Promise<{
  filename: string;
  explanation: string;
  suggested_questions: string[];
  citations: Citation[];
}> {
  const res = await fetch('/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  });
  return handleResponse(res);
}

export async function askQuestion(
  question: string,
  sourceFilter?: string | null
): Promise<{
  answer: string;
  refused: boolean;
  threshold_short_circuit: boolean;
  best_distance: number | null;
  citations: Citation[];
  followups: string[];
}> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      source_filter: sourceFilter || null,
    }),
  });
  return handleResponse(res);
}
