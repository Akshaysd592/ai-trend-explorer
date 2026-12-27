import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GetTrendsParams, PagedResult, Trend } from '@/types/trend';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

function getAuthHeaders(): HeadersInit {
  if (typeof window === 'undefined') {
    return {};
  }
  const token = localStorage.getItem('accessToken');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.accessToken) {
          localStorage.setItem('accessToken', data.accessToken);
          if (data.refreshToken) {
            localStorage.setItem('refreshToken', data.refreshToken);
          }
          return data.accessToken as string;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function fetchWithAuth(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...init.headers,
      ...getAuthHeaders(),
    },
  });

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return fetch(url, {
        ...init,
        headers: {
          ...init.headers,
          Authorization: `Bearer ${newToken}`,
        },
      });
    }
  }
  return response;
}

export interface AnalyzeTrendResponse {
  trendId: number;
  status: 'QUEUED' | 'ALREADY_QUEUED' | 'ALREADY_ANALYZED';
  message: string;
}

export interface IntelligenceSource {
  id: number;
  title: string;
  source: string;
  repository_url?: string | null;
  stars: number;
  trend_score: number;
  trend_status: 'CURRENT' | 'ARCHIVED';
  last_seen_at?: string | null;
  archived_at?: string | null;
}

export interface IntelligenceAnswer {
  session_id?: string;
  answer: string;
  intent: string;
  sources: IntelligenceSource[];
}

export interface StreamIntelligenceCallbacks {
  onMetadata?: (meta: { session_id: string; intent: string; sources: IntelligenceSource[] }) => void;
  onToken?: (token: string) => void;
  onDone?: (payload: { session_id: string; intent: string; answer: string }) => void;
}

export async function fetchIntelligenceHistory(sessionId: string): Promise<{
  session_id: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
}> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/api/v1/intelligence/chat/${encodeURIComponent(sessionId)}/history`
  );
  if (!response.ok) {
    return { session_id: sessionId, messages: [] };
  }
  return response.json();
}

export async function askIntelligence(
  question: string,
  includeArchived: boolean,
  sessionId?: string | null
): Promise<IntelligenceAnswer> {
  const response = await fetchWithAuth(`${API_BASE_URL}/api/v1/intelligence/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question,
      include_archived: includeArchived,
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Intelligence request failed: ${response.statusText}`);
  }
  return response.json();
}

export async function streamIntelligence(
  question: string,
  includeArchived: boolean,
  sessionId: string | null,
  callbacks: StreamIntelligenceCallbacks
): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/api/v1/intelligence/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question,
      include_archived: includeArchived,
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Please sign in to chat with the AI Trend Assistant.');
    }
    const detail = await response.text();
    throw new Error(detail || `Intelligence stream failed: ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processBlock = (block: string) => {
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join('\n'));
    if (eventName === 'metadata') {
      callbacks.onMetadata?.(payload);
    } else if (eventName === 'token') {
      callbacks.onToken?.(payload.token ?? '');
    } else if (eventName === 'done') {
      callbacks.onDone?.(payload);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      if (block.trim()) {
        processBlock(block);
      }
    }
  }
  if (buffer.trim()) {
    processBlock(buffer);
  }
}

export async function fetchTrends(params: GetTrendsParams): Promise<PagedResult<Trend>> {
  const queryParams = new URLSearchParams();

  if (params.source && params.source !== 'ALL') {
    queryParams.append('source', params.source);
  }
  if (params.language) {
    queryParams.append('language', params.language);
  }
  if (params.q) {
    queryParams.append('q', params.q);
  }
  if (params.page !== undefined) {
    queryParams.append('page', params.page.toString());
  }
  if (params.size !== undefined) {
    queryParams.append('size', params.size.toString());
  }
  if (params.sortBy) {
    queryParams.append('sortBy', params.sortBy);
  }
  if (params.sortDir) {
    queryParams.append('sortDir', params.sortDir);
  }
  if (params.includeArchived) {
    queryParams.append('includeArchived', 'true');
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/trends?${queryParams.toString()}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch trends: ${response.statusText}`);
  }

  return response.json();
}

export async function fetchTrendById(id: number | string): Promise<Trend> {
  const response = await fetch(`${API_BASE_URL}/api/v1/trends/${id}`);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Trend not found');
    }
    throw new Error(`Failed to fetch trend details: ${response.statusText}`);
  }
  return response.json();
}

export async function triggerAiAnalysis(id: number | string): Promise<AnalyzeTrendResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/trends/${id}/analyze`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(),
    },
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Please sign in to request AI analysis');
    }
    throw new Error(`AI Analysis request failed: ${response.statusText}`);
  }
  return response.json();
}

export async function triggerLiveIngestion(): Promise<{ totalIngested: number; githubCount: number; huggingFaceCount: number }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/trends/ingest`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(),
    },
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Admin privileges required to sync live trends');
    }
    throw new Error(`Live trend ingestion failed: ${response.statusText}`);
  }
  return response.json();
}

export function useTrends(params: GetTrendsParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['trends', params],
    queryFn: () => fetchTrends(params),
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    ...options,
  });
}

export function useTrend(id: number | string) {
  return useQuery({
    queryKey: ['trend', id],
    queryFn: () => fetchTrendById(id),
    enabled: !!id,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAnalyzeTrend() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => triggerAiAnalysis(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['trend', id] });
      queryClient.invalidateQueries({ queryKey: ['trends'] });
    },
  });
}

export function useIngestTrends() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => triggerLiveIngestion(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trends'] });
    },
  });
}
