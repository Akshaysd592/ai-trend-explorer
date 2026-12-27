'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Trend } from '@/types/trend';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatCompactCount, formatMomentumScore } from '@/lib/utils';
import { ExternalLink, Star, GitFork } from 'lucide-react';

interface TrendCardProps {
  trend: Trend;
  viewMode: 'grid' | 'list';
}

export const TrendCard: React.FC<TrendCardProps> = ({ trend, viewMode }) => {
  const router = useRouter();

  const handleCardClick = () => {
    router.push(`/trends/${trend.id}`);
  };

  const sourceBadge =
    trend.source === 'GITHUB' ? (
      <Badge variant="github">GitHub</Badge>
    ) : (
      <Badge variant="huggingface">Hugging Face</Badge>
    );

  const metricLabel = trend.source === 'HUGGING_FACE' ? 'likes' : 'stars';
  const secondaryMetric =
    trend.source === 'HUGGING_FACE' && !trend.forks
      ? '—'
      : `${formatCompactCount(trend.forks)} forks`;

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleCardClick}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCardClick();
          }
        }}
        className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 border-b border-[#DFE8EF] bg-white px-4 py-3 transition-colors hover:bg-[#EAF4FC]/45"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {sourceBadge}
          {trend.trendStatus === 'ARCHIVED' && <Badge variant="secondary">Archived</Badge>}
          <span className="truncate text-[15px] font-semibold text-[#10202E]">{trend.title}</span>
          {trend.language && (
            <span className="hidden text-xs text-[#526575] sm:inline">{trend.language}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-5 text-[13px] tabular-nums text-[#526575]">
          <span className="hidden items-center gap-1 sm:inline-flex">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            {formatCompactCount(trend.stars)}
          </span>
          <span className="hidden md:inline">{secondaryMetric}</span>
          <span className="font-semibold text-[#10202E]">{formatMomentumScore(trend.trendScore)}</span>
          <a
            href={trend.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-semibold text-[#1457D9] hover:underline"
          >
            <span>Open</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <Card
      onClick={handleCardClick}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      className="flex cursor-pointer flex-col justify-between transition-colors hover:border-[#1457D9]/50"
    >
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {sourceBadge}
            {trend.trendStatus === 'ARCHIVED' && <Badge variant="secondary">Archived</Badge>}
          </div>
          <span className="text-[20px] font-semibold leading-none tabular-nums text-[#10202E]">
            {formatMomentumScore(trend.trendScore)}
          </span>
        </div>
        <CardTitle className="line-clamp-1 pt-1 text-[15px]">{trend.title}</CardTitle>
      </CardHeader>

      <CardContent className="space-y-3 pb-3">
        <p className="line-clamp-2 text-[13px] leading-relaxed text-[#526575]">
          {trend.description || 'No description provided.'}
        </p>
        <div className="flex items-center gap-3 text-[12px] tabular-nums text-[#526575]">
          <span className="inline-flex items-center gap-1 font-medium text-[#10202E]">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            {formatCompactCount(trend.stars)} {metricLabel}
          </span>
          <span className="inline-flex items-center gap-1">
            <GitFork className="h-3.5 w-3.5" />
            {secondaryMetric}
          </span>
        </div>
      </CardContent>

      <CardFooter className="text-[12px]">
        <span className="truncate text-[#526575]">
          {trend.topics?.slice(0, 2).join(', ') || trend.language || 'AI'}
        </span>
        <a
          href={trend.repositoryUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1457D9] hover:underline"
        >
          <span>Open</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </CardFooter>
    </Card>
  );
};
