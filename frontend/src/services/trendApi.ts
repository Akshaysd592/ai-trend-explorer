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
  answer: string;
  intent: string;
  sources: IntelligenceSource[];
}

export async function askIntelligence(
  question: string,
  includeArchived: boolean
): Promise<IntelligenceAnswer> {
  const response = await fetch(`${API_BASE_URL}/api/v1/intelligence/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ question, include_archived: includeArchived }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Intelligence request failed: ${response.statusText}`);
  }
  return response.json();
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
