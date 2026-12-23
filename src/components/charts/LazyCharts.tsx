'use client';

import dynamic from 'next/dynamic';
import { useI18n } from '@/i18n/client';

// Recharts is the biggest dependency of the app (~120 kB). Charts load after the page is already usable, in their own chunk,
// with a placeholder of the same height so the layout does not jump.
function ChartSkeleton({ height }: { height: number }) {
  const { t } = useI18n();
  return (
    <div className="chart-skeleton skeleton w-full" style={{ height }} role="status">
      <span className="chart-skeleton-label">{t('common.loading')}</span>
    </div>
  );
}
const placeholder = (height: number) => <ChartSkeleton height={height} />;

type Mod = typeof import('./Charts');

export const DonutChart = dynamic<React.ComponentProps<Mod['DonutChart']>>(() => import('./Charts').then((m) => m.DonutChart), { ssr: false, loading: () => placeholder(220) });
export const BarsChart = dynamic<React.ComponentProps<Mod['BarsChart']>>(() => import('./Charts').then((m) => m.BarsChart), { ssr: false, loading: () => placeholder(260) });
export const LinesChart = dynamic<React.ComponentProps<Mod['LinesChart']>>(() => import('./Charts').then((m) => m.LinesChart), { ssr: false, loading: () => placeholder(260) });
export const GrowthChart = dynamic<React.ComponentProps<Mod['GrowthChart']>>(() => import('./Charts').then((m) => m.GrowthChart), { ssr: false, loading: () => placeholder(280) });
