'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { useTrend, useAnalyzeTrend } from '@/services/trendApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCompactCount, formatMomentumScore } from '@/lib/utils';
import {
  ArrowLeft,
  Star,
  GitFork,
  ExternalLink,
  Code,
  Cpu,
  Calendar,
  Layers,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  Brain,
  Share2,
} from 'lucide-react';

interface TrendDetailsPageProps {
  params: Promise<{ id: string }>;
}

export default function TrendDetailsPage({ params }: TrendDetailsPageProps) {
  const resolvedParams = use(params);
  const trendId = resolvedParams.id;

  const { data: trend, isLoading, isError, error, refetch } = useTrend(trendId);
  const { mutate: runAnalysis, isPending: isAnalyzing } = useAnalyzeTrend();

  const [copied, setCopied] = React.useState(false);
  const [analysisFeedback, setAnalysisFeedback] = React.useState<string | null>(null);

  const handleRunAnalysis = () => {
    if (!trend) return;
    setAnalysisFeedback(null);
    runAnalysis(trend.id, {
      onSuccess: (res) => {
        setAnalysisFeedback(res.message);
        if (res.status === 'QUEUED') {
          setTimeout(() => refetch(), 2500);
        }
        setTimeout(() => setAnalysisFeedback(null), 5000);
      },
      onError: (err) => {
        setAnalysisFeedback((err as Error)?.message || 'AI analysis request failed');
        setTimeout(() => setAnalysisFeedback(null), 5000);
      },
    });
  };

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-64 w-full rounded-[20px]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-[14px] lg:col-span-2" />
          <Skeleton className="h-64 rounded-[14px]" />
        </div>
      </div>
    );
  }

  if (isError || !trend) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Card className="border-red-200 bg-red-50 p-8 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-3 text-xl font-semibold text-red-900">Trend not found</h1>
          <p className="mt-1 text-sm text-red-700">
            {(error as Error)?.message || `Could not find details for Trend #${trendId}.`}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link href="/">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to dashboard
              </Button>
            </Link>
            <Button size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const metricLabel = trend.source === 'HUGGING_FACE' ? 'Likes' : 'Stars';

  return (
    <div className="min-h-[calc(100vh-56px)] bg-white py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Breadcrumb + Share */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#526575] transition-colors hover:text-[#1457D9]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to trends</span>
          </Link>

          <Button variant="outline" size="sm" onClick={handleShare}>
            {copied ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </Button>
        </div>

        {/* Hero Spotlight Card */}
        <section className="space-y-6 rounded-[20px] bg-[#EAF4FC] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {trend.source === 'GITHUB' ? (
                  <Badge variant="github">GitHub</Badge>
                ) : (
                  <Badge variant="huggingface">Hugging Face</Badge>
                )}
                {trend.trendStatus === 'ARCHIVED' && (
                  <Badge variant="secondary">Archived</Badge>
                )}
                {trend.language && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526575]">
                    <Code className="h-3.5 w-3.5" />
                    {trend.language}
                  </span>
                )}
              </div>
              <h1 className="break-words text-2xl font-semibold tracking-tight text-[#10202E] sm:text-4xl">
                {trend.title}
              </h1>
            </div>

            <a
              href={trend.repositoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
            >
              <Button>
                <span>Open source</span>
                <ExternalLink className="h-4 w-4" />
              </Button>
            </a>
          </div>

          <p className="max-w-3xl text-[15px] leading-relaxed text-[#526575]">
            {trend.description || 'No description provided.'}
          </p>

          {/* Metrics Row */}
          <div className="grid grid-cols-2 gap-3 border-t border-[#D3E5F8] pt-5 sm:grid-cols-4">
            <div className="rounded-xl bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526575]">
                <Star className="h-3.5 w-3.5 text-amber-500" />
                <span>{metricLabel}</span>
              </div>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[#10202E]">
                {formatCompactCount(trend.stars)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526575]">
                <GitFork className="h-3.5 w-3.5" />
                <span>Forks</span>
              </div>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[#10202E]">
                {trend.source === 'HUGGING_FACE' && !trend.forks
                  ? '—'
                  : formatCompactCount(trend.forks)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526575]">
                <Cpu className="h-3.5 w-3.5 text-[#1457D9]" />
                <span>Momentum score</span>
              </div>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[#1457D9]">
                {formatMomentumScore(trend.trendScore)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-4">
              <div className="text-xs font-medium text-[#526575]">Status</div>
              <p className="mt-1 text-xl font-semibold text-[#10202E]">
                {trend.trendStatus === 'ARCHIVED' ? 'Archived' : 'Current'}
              </p>
            </div>
          </div>
        </section>

        {/* AI Insights + Metadata */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF4FC] text-[#1457D9]">
                  <Brain className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">AI Summary &amp; Classification</CardTitle>
                  <p className="text-xs text-[#526575]">On-demand trend analysis</p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleRunAnalysis}
                disabled={isAnalyzing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin text-[#1457D9]' : ''}`} />
                <span>{isAnalyzing ? 'Analyzing…' : 'Re-run AI analysis'}</span>
              </Button>
            </CardHeader>

            <CardContent className="space-y-5">
              {analysisFeedback && (
                <div className="rounded-lg border border-[#D3E5F8] bg-[#EAF4FC] px-3.5 py-2.5 text-xs font-medium text-[#1457D9]">
                  {analysisFeedback}
                </div>
              )}

              {trend.aiCategory && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#526575]">Category</span>
                  <div>
                    <Badge>{trend.aiCategory}</Badge>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#526575]">Summary</span>
                <div className="rounded-xl border border-[#DFE8EF] bg-[#EAF4FC]/25 p-4 text-sm leading-relaxed text-[#10202E]">
                  {trend.aiSummary ? (
                    <p>{trend.aiSummary}</p>
                  ) : (
                    <p className="text-[#526575]">
                      No automated summary generated yet. Click Re-run AI analysis above to generate one.
                    </p>
                  )}
                </div>
              </div>

              {trend.topics && trend.topics.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#526575]">
                    <Layers className="h-3.5 w-3.5" />
                    <span>Topics</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {trend.topics.map((topic, i) => (
                      <Badge key={i} variant="outline">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-[#1457D9]" />
                <span>Tracking metadata</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-[#DFE8EF] pb-2.5">
                <span className="text-[#526575]">Trend ID</span>
                <span className="font-mono font-semibold text-[#10202E]">#{trend.id}</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#DFE8EF] pb-2.5">
                <span className="text-[#526575]">Source</span>
                <span className="font-semibold text-[#10202E]">{trend.source}</span>
              </div>
              {trend.language && (
                <div className="flex items-center justify-between border-b border-[#DFE8EF] pb-2.5">
                  <span className="text-[#526575]">Language</span>
                  <span className="font-semibold text-[#10202E]">{trend.language}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-b border-[#DFE8EF] pb-2.5">
                <span className="text-[#526575]">First ingested</span>
                <span className="text-[#10202E]">
                  {trend.createdAt ? new Date(trend.createdAt).toLocaleDateString() : 'Recent'}
                </span>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-[#526575]">Last updated</span>
                <span className="text-[#10202E]">
                  {trend.updatedAt ? new Date(trend.updatedAt).toLocaleDateString() : 'Just now'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
