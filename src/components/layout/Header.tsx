'use client';

import { LanguageSwitcher } from './LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';
import { Wordmark } from './Wordmark';

/** Slim top bar for mobile/tablet; desktop uses the sidebar. */
export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur lg:hidden">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
        <Wordmark />
        <div className="ml-auto flex items-center gap-1">
          <LanguageSwitcher />
          <NotificationBell />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
