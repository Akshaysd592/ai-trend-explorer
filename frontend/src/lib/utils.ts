import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCompactCount(value?: number | null): string {
  if (value === undefined || value === null) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString();
}

export function formatMomentumScore(score?: number | null): string {
  if (score === undefined || score === null) return '0';
  if (score >= 1_000_000) return `${(score / 1_000_000).toFixed(1)}M`;
  if (score >= 1_000) return `${(score / 1_000).toFixed(1)}k`;
  return Math.round(score).toString();
}

export function buildTrendSparkline(params: {
  id: number;
  stars?: number;
  forks?: number;
  trendScore?: number;
  trendStatus?: string;
}) {
  const { id, stars = 0, forks = 0, trendScore = 0, trendStatus } = params;
  const xs = [10, 120, 230, 340, 450, 560, 680];
  const isArchived = trendStatus === 'ARCHIVED';
  const normalizedScore = Math.min(1, Math.max(0.15, Math.log10(Math.max(10, trendScore)) / 7));
  const forkRatio = stars > 0 ? Math.min(1, (forks * 8) / stars) : 0.25;

  // Deterministic per-trend wave + real score/archived slope
  const ys = xs.map((_, idx) => {
    const t = idx / (xs.length - 1);
    const wave = Math.sin((id * 1.7 + idx * 1.35)) * (6 + forkRatio * 8);
    if (isArchived) {
      const y = 34 + t * 52 + wave * 0.6;
      return Math.round(Math.min(108, Math.max(14, y)));
    }
    const startY = 98 - normalizedScore * 16;
    const endY = 46 - normalizedScore * 32;
    const curve = Math.pow(t, 0.85 + (id % 3) * 0.2);
    const y = startY + (endY - startY) * curve + wave * (1 - t * 0.4);
    return Math.round(Math.min(108, Math.max(12, y)));
  });

  const linePoints = xs.map((x, i) => `${x},${ys[i]}`).join(' ');
  const areaPoints = `${linePoints} ${xs[xs.length - 1]},116 ${xs[0]},116`;
  const lastX = xs[xs.length - 1];
  const lastY = ys[ys.length - 1];

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayIdx = new Date().getDay();
  const dayLabels = Array.from({ length: 6 }, (_, i) => {
    const idx = (todayIdx - 6 + i + 7) % 7;
    return weekdays[idx];
  });

  return { linePoints, areaPoints, lastX, lastY, dayLabels };
}
