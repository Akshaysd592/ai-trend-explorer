'use client';

import React from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { setLanguage, setSearchKeyword, setSource, setViewMode } from '@/store/uiSlice';
import { useIngestTrends, useTrends } from '@/services/trendApi';
import { useHasMounted } from '@/hooks/useHasMounted';
import { TrendFilters } from '@/components/TrendFilters';
import { TrendCard } from '@/components/TrendCard';
import { Pagination } from '@/components/Pagination';
import { IntelligenceChat } from '@/components/IntelligenceChat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { buildTrendSparkline, formatCompactCount, formatMomentumScore } from '@/lib/utils';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  Filter,
  Grid,
  List,
  LogIn,
  MessageSquare,
  RefreshCw,
  TrendingUp,
  UserPlus,
} from 'lucide-react';

export default function Home() {
  const dispatch = useDispatch();
  const hasMounted = useHasMounted();
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const { selectedSource, searchKeyword, selectedLanguage, sortBy, sortDir, page, viewMode } =
    useSelector((state: RootState) => state.ui);

  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [spotlightIndex, setSpotlightIndex] = React.useState(0);
  const [assistantOpen, setAssistantOpen] = React.useState(true);

  const isAdmin = Boolean(user?.roles?.includes('ROLE_ADMIN'));
  const { mutate: triggerIngest, isPending: isSyncing } = useIngestTrends();

  const { data, isLoading, isError, error, refetch, isFetching } = useTrends(
    {
      source: selectedSource,
      language: selectedLanguage,
      q: searchKeyword,
      page,
      size: 10,
      sortBy,
      sortDir,
      includeArchived,
    },
    { enabled: hasMounted && isAuthenticated }
  );

  const trendList = data?.content || [];

  React.useEffect(() => {
    setSpotlightIndex(0);
  }, [page, selectedSource, searchKeyword, selectedLanguage, sortBy, sortDir, includeArchived]);

  const activeIndex = trendList.length > 0 ? Math.min(spotlightIndex, trendList.length - 1) : 0;
  const spotlightTrend = trendList[activeIndex];
  const remainingTrends = trendList.filter((_, idx) => idx !== activeIndex);
  const sparkline = spotlightTrend ? buildTrendSparkline(spotlightTrend) : null;

  const hasActiveFilters =
    selectedSource !== 'ALL' || Boolean(searchKeyword.trim()) || Boolean(selectedLanguage);

  const clearAllFilters = () => {
    dispatch(setSource('ALL'));
    dispatch(setSearchKeyword(''));
    dispatch(setLanguage(''));
    setIncludeArchived(false);
  };

  const stepSpotlight = (delta: number) => {
    if (trendList.length === 0) return;
    setSpotlightIndex((prev) => (prev + delta + trendList.length) % trendList.length);
  };

  // Prevent hydration mismatch before client auth state loads
  if (!hasMounted) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-6 bg-white p-6 sm:p-10">
        <Skeleton className="h-[280px] w-full rounded-[20px]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Skeleton className="h-44 rounded-[14px]" />
          <Skeleton className="h-44 rounded-[14px]" />
          <Skeleton className="h-44 rounded-[14px]" />
        </div>
      </div>
    );
  }

  // ============================================================================
  // GUEST / LOGGED-OUT PRODUCT HOME PAGE
  // ============================================================================
  if (!isAuthenticated) {
    return (
      <div className="min-h-[calc(100vh-56px)] bg-white">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
          {/* Product Hero Banner */}
          <section className="rounded-[20px] bg-[#EAF4FC] p-8 sm:p-12">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <Badge>AI Repository &amp; Model Intelligence</Badge>
                <h1 className="text-3xl font-semibold tracking-tight text-[#10202E] sm:text-5xl sm:leading-tight">
                  Track what is actually accelerating in AI.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[#526575]">
                  AI Trend Explorer aggregates trending open-source repositories and AI models,
                  scores their momentum, and pairs live metrics with a grounded RAG assistant.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link href="/login">
                    <Button size="lg">
                      <LogIn className="h-4 w-4" />
                      <span>Sign in to dashboard</span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/register">
                    <Button variant="outline" size="lg">
                      <UserPlus className="h-4 w-4" />
                      <span>Create free account</span>
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Product Preview Card */}
              <div className="lg:col-span-5">
                <Card className="border-[#D3E5F8] bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <Badge>Repositories &amp; Models</Badge>
                    <span className="text-xs font-semibold text-[#1457D9]">Live Momentum</span>
                  </div>
                  <h2 className="mt-3 text-xl font-semibold text-[#10202E]">
                    Unified Trend Workspace
                  </h2>
                  <p className="mt-1 text-sm text-[#526575]">
                    Sign in to unlock the Spotlight view, language filters, and streaming AI assistant.
                  </p>
                  <svg viewBox="0 0 320 80" className="mt-4 h-20 w-full text-[#1457D9]">
                    <polygon
                      points="6,68 58,58 110,52 162,40 214,30 266,18 312,10 312,76 6,76"
                      fill="#EAF4FC"
                    />
                    <polyline
                      points="6,68 58,58 110,52 162,40 214,30 266,18 312,10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="312" cy="10" r="4" fill="currentColor" />
                  </svg>
                </Card>
              </div>
            </div>
          </section>

          {/* Product Highlights */}
          <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF4FC] text-[#1457D9]">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <CardTitle className="pt-2 text-lg">Multi-Source Momentum</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-[#526575]">
                  Combines repository stars, forks, model downloads, and community likes into a single ranked view.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF4FC] text-[#1457D9]">
                  <Bot className="h-5 w-5" />
                </div>
                <CardTitle className="pt-2 text-lg">Streaming AI Assistant</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-[#526575]">
                  Ask multi-turn questions backed by SQL analytics, pgvector embeddings, and indexed project READMEs.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF4FC] text-[#1457D9]">
                  <Filter className="h-5 w-5" />
                </div>
                <CardTitle className="pt-2 text-lg">Fast Filtering &amp; History</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-[#526575]">
                  Slice by source, language, or momentum score, and include archived snapshots whenever you need historical context.
                </p>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED AIRY SPOTLIGHT DASHBOARD
  // ============================================================================
  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] max-w-[1440px] flex-col bg-white lg:flex-row">
      <TrendFilters
        includeArchived={includeArchived}
        onToggleArchived={setIncludeArchived}
      />

      {/* Center Workspace */}
      <section className="flex min-w-0 flex-1 flex-col gap-6 p-5 sm:p-8">
        {/* Title + Stepper + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#10202E]">
              Trending now
            </h1>
            {trendList.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => stepSpotlight(-1)}
                  aria-label="Previous trend"
                  className="h-9 w-9"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-[13px] font-medium tabular-nums text-[#526575]">
                  {activeIndex + 1} of {trendList.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => stepSpotlight(1)}
                  aria-label="Next trend"
                  className="h-9 w-9"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-[#DFE8EF] bg-white p-0.5">
              <button
                type="button"
                onClick={() => dispatch(setViewMode('grid'))}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[#EAF4FC] text-[#1457D9]'
                    : 'text-[#526575] hover:text-[#10202E]'
                }`}
                title="Grid view"
              >
                <Grid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => dispatch(setViewMode('list'))}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#EAF4FC] text-[#1457D9]'
                    : 'text-[#526575] hover:text-[#10202E]'
                }`}
                title="List view"
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin text-[#1457D9]' : ''}`} />
              <span className="hidden sm:inline">{isFetching ? 'Refreshing' : 'Refresh'}</span>
            </Button>

            <Button
              type="button"
              variant={assistantOpen ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setAssistantOpen((open) => !open)}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Assistant</span>
            </Button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="space-y-6">
            <Skeleton className="h-[340px] w-full rounded-[20px]" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Skeleton className="h-44 rounded-[14px]" />
              <Skeleton className="h-44 rounded-[14px]" />
              <Skeleton className="h-44 rounded-[14px]" />
            </div>
          </div>
        )}

        {/* Error State */}
        {isError && (
          <Card className="mx-auto max-w-lg border-red-200 bg-red-50 p-8 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-red-600" />
            <h2 className="mt-3 text-lg font-semibold text-red-900">Unable to load trends</h2>
            <p className="mt-1 text-sm text-red-700">
              {(error as Error)?.message || 'The API Gateway is temporarily unreachable.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-4">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </Card>
        )}

        {/* Empty / No Trends Available Fallback */}
        {!isLoading && !isError && trendList.length === 0 && (
          <Card className="mx-auto max-w-lg border-[#DFE8EF] bg-[#EAF4FC]/45 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF4FC] text-[#1457D9]">
              <Database className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[#10202E]">
              {hasActiveFilters ? 'No trends match your filters' : 'No trends available yet'}
            </h2>
            <p className="mt-1.5 text-sm text-[#526575]">
              {hasActiveFilters
                ? 'Try clearing your source, language, or search keyword filters to see all collected trends.'
                : 'No repositories or models have been ingested yet. Refresh or sync live trends to populate the dashboard.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {hasActiveFilters && (
                <Button variant="default" size="sm" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              {isAdmin && !hasActiveFilters && (
                <Button
                  size="sm"
                  disabled={isSyncing}
                  onClick={() => triggerIngest(undefined, { onSuccess: () => refetch() })}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Syncing…' : 'Sync Live Trends'}
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Spotlight + Remaining Cards */}
        {!isLoading && !isError && spotlightTrend && (
          <div className="space-y-6">
            {/* #1 Spotlight Card */}
            <article className="flex flex-col justify-between gap-6 rounded-[20px] bg-[#EAF4FC] p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#1457D9]">
                      #{page * 10 + activeIndex + 1}
                    </span>
                    {spotlightTrend.source === 'GITHUB' ? (
                      <Badge variant="github">GitHub</Badge>
                    ) : (
                      <Badge variant="huggingface">Hugging Face</Badge>
                    )}
                    {spotlightTrend.trendStatus === 'ARCHIVED' && (
                      <Badge variant="secondary">Archived</Badge>
                    )}
                    {spotlightTrend.language && (
                      <span className="text-[13px] font-medium text-[#526575]">
                        {spotlightTrend.language}
                      </span>
                    )}
                  </div>

                  <Link href={`/trends/${spotlightTrend.id}`} className="group block">
                    <h2 className="truncate text-2xl font-semibold tracking-tight text-[#10202E] group-hover:text-[#1457D9] sm:text-[34px] sm:leading-tight">
                      {spotlightTrend.title}
                    </h2>
                  </Link>

                  <p className="line-clamp-2 max-w-2xl text-[15px] leading-relaxed text-[#526575]">
                    {spotlightTrend.aiSummary || spotlightTrend.description || 'No description available.'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-start sm:items-end">
                  <span className="text-5xl font-semibold leading-none tabular-nums text-[#10202E] sm:text-[72px]">
                    {formatMomentumScore(spotlightTrend.trendScore)}
                  </span>
                  <span className="mt-1 text-[13px] font-medium text-[#526575]">
                    Momentum score
                  </span>
                </div>
              </div>

              {/* 7-day SVG Momentum Sparkline */}
              {sparkline && (
                <div className="space-y-1.5">
                  <svg viewBox="0 0 700 120" className="h-[110px] w-full text-[#1457D9]">
                    <polygon points={sparkline.areaPoints} fill="#D3E5F8" />
                    <polyline
                      points={sparkline.linePoints}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx={sparkline.lastX} cy={sparkline.lastY} r="5" fill="currentColor" />
                  </svg>
                  <div className="flex items-center justify-between text-[12px] text-[#526575]">
                    {sparkline.dayLabels.map((day) => (
                      <span key={day}>{day}</span>
                    ))}
                    <span className="font-semibold text-[#1457D9]">
                      {spotlightTrend.aiCategory || 'Trending trajectory'}
                    </span>
                  </div>
                </div>
              )}

              {/* Spotlight Footer */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#D3E5F8] pt-4">
                <div className="flex flex-wrap items-center gap-4 text-[13px]">
                  <span className="font-semibold tabular-nums text-[#10202E]">
                    {formatCompactCount(spotlightTrend.stars)}{' '}
                    {spotlightTrend.source === 'HUGGING_FACE' ? 'likes' : 'stars'}
                  </span>
                  <span className="font-medium tabular-nums text-[#526575]">
                    {spotlightTrend.source === 'HUGGING_FACE' && !spotlightTrend.forks
                      ? '—'
                      : `${formatCompactCount(spotlightTrend.forks)} forks`}
                  </span>
                  {spotlightTrend.topics && spotlightTrend.topics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {spotlightTrend.topics.slice(0, 3).map((topic, idx) => (
                        <Badge key={idx} variant="outline" className="border-white bg-white">
                          {topic}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link href={`/trends/${spotlightTrend.id}`}>
                    <Button variant="outline" size="sm">
                      Details
                    </Button>
                  </Link>
                  <a
                    href={spotlightTrend.repositoryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button size="sm">
                      <span>
                        {spotlightTrend.source === 'GITHUB'
                          ? 'View on GitHub'
                          : 'View on Hugging Face'}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </div>
            </article>

            {/* Remaining Cards / List Rows */}
            {remainingTrends.length > 0 && (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'
                    : 'overflow-hidden rounded-[14px] border border-[#DFE8EF]'
                }
              >
                {remainingTrends.map((trend) => (
                  <TrendCard
                    key={trend.id}
                    trend={trend}
                    viewMode={viewMode || 'grid'}
                  />
                ))}
              </div>
            )}

            {data && (
              <Pagination
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                isLast={data.last}
              />
            )}
          </div>
        )}
      </section>

      {/* Right Assistant Drawer */}
      {assistantOpen && (
        <IntelligenceChat
          includeArchived={includeArchived}
          isAuthenticated={isAuthenticated}
          spotlightTitle={spotlightTrend?.title}
        />
      )}
    </div>
  );
}
