'use client';

import Link from 'next/link';
import { Wordmark } from './Wordmark';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/i18n/client';
import { Icon } from './Icon';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NAV_ICONS, NAV_GROUPS, PRIMARY_NAV, isActive, type NavItem } from './nav';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';

/** Desktop navigation (lg and up). */
export function Sidebar({ theme }: { theme: 'dark' | 'light' }) {
  const { t } = useI18n();
  const pathname = usePathname();

  const link = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-control px-3 py-2 text-sm transition ${
          active ? 'bg-raised font-medium text-ink shadow-[inset_2px_0_0_rgb(var(--accent))]' : 'text-subtle hover:bg-raised/60 hover:text-ink'
        }`}
      >
        <Icon d={item.icon} className={`h-[18px] w-[18px] ${active ? 'text-brand-600 dark:text-brand-400' : ''}`} />
        {t(item.key)}
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r-[3px] border-double border-line bg-surface px-3 py-5 lg:flex">
      <Wordmark className="mb-5 px-3" />
      <Link href="/transactions/new" className="btn-primary mb-5 w-full">
        <Icon d={NAV_ICONS.plus} className="h-4 w-4" />
        {t('common.quickAdd')}
      </Link>
      <nav aria-label={t('nav.main')} className="space-y-0.5">
        {PRIMARY_NAV.map(link)}
      </nav>
      {NAV_GROUPS.map((g) => (
        <div key={g.labelKey}>
          <div className="eyebrow mb-1 mt-6 px-3">{t(g.labelKey)}</div>
          <nav aria-label={t(g.labelKey)} className="space-y-0.5">
            {g.items.map(link)}
          </nav>
        </div>
      ))}
      <div className="mt-auto flex items-center justify-between gap-2 px-1 pt-4">
        <LanguageSwitcher />
        <div className="flex items-center">
          <NotificationBell />
          <ThemeToggle theme={theme} />
        </div>
      </div>
    </aside>
  );
}
