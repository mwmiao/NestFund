'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { Icon } from './Icon';
import { NAV_GROUPS, MOBILE_SHEET_EXTRA, MOBILE_TABS, NAV_ICONS, isActive, isMobileMoreActive } from './nav';

// Equal widths while the labels fit. No min-w-0: a long label (a wide face, a narrow phone) widens its own tab instead of being cut.
const TAB = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-xs font-medium';

/**
 * Mobile/tablet navigation (below lg): Home, Transactions, Budget, an add button docked in the middle of the bar, and a "More" tab that opens the rest in a modal sheet.
 * The sheet is a native <dialog>: the browser provides the focus trap, Escape, the inert background and focus return.
 */
export function BottomNav() {
  const { t } = useI18n();
  const pathname = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => sheet.current?.close(), [pathname]);
  // The form screens have their own sticky save bar; the add button would only get in the way.
  const hideAdd = /^\/transactions\/(new|\d+)/.test(pathname) || pathname.startsWith('/setup');

  return (
    <>
      <dialog
        ref={sheet}
        id="more-sheet"
        aria-label={t('nav.more')}
        onClose={() => setOpen(false)}
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] top-auto m-0 w-auto max-w-none rounded-card border border-line bg-surface p-2 text-ink shadow-pop backdrop:bg-black/40 lg:hidden"
      >
        {[{ labelKey: 'nav.groupSave', items: MOBILE_SHEET_EXTRA }, ...NAV_GROUPS].map((g) => (
          <nav key={g.labelKey} aria-label={t(g.labelKey)} className="mb-1">
            <div className="eyebrow px-3 pb-1 pt-2">{t(g.labelKey)}</div>
            <div className="grid grid-cols-2 gap-1">
              {g.items.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  aria-current={isActive(pathname, i.href) ? 'page' : undefined}
                  className={`flex min-h-12 items-center gap-2.5 rounded-control px-3 py-2 text-sm font-medium transition hover:bg-raised ${
                    isActive(pathname, i.href) ? 'bg-raised text-ink' : 'text-subtle'
                  }`}
                >
                  <Icon d={i.icon} className="h-5 w-5 shrink-0" />
                  <span className="truncate">{t(i.key)}</span>
                </Link>
              ))}
            </div>
          </nav>
        ))}
      </dialog>
      <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl">
          {MOBILE_TABS.map((i, n) => {
            const active = isActive(pathname, i.href);
            return (
              <Fragment key={i.href}>
                {/* The add action sits in the bar itself, so it can never cover the page. */}
                {n === 2 && !hideAdd && (
                  <Link href="/transactions/new" aria-label={t('common.quickAdd')} className="flex min-h-14 flex-1 items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-control bg-brand-700 text-white shadow-pop transition active:scale-95">
                      <Icon d={NAV_ICONS.plus} className="h-6 w-6" />
                    </span>
                  </Link>
                )}
                <Link href={i.href} aria-current={active ? 'page' : undefined} className={`${TAB} ${active ? 'text-brand-700 dark:text-brand-400' : 'text-subtle'}`}>
                  <Icon d={i.icon} className="h-[22px] w-[22px] shrink-0" />
                  <span className="max-w-full truncate">{t(i.key)}</span>
                </Link>
              </Fragment>
            );
          })}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="more-sheet"
            onClick={() => {
              setOpen(true);
              sheet.current?.showModal();
            }}
            className={`${TAB} ${open || isMobileMoreActive(pathname) ? 'text-brand-700 dark:text-brand-400' : 'text-subtle'}`}
          >
            <Icon d={NAV_ICONS.more} className="h-[22px] w-[22px] shrink-0" />
            <span className="max-w-full truncate">{t('nav.more')}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
