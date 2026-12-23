import Link from 'next/link';
import { EmptyArt } from '@/components/EmptyArt';
import { getI18n } from '@/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('notFound.title') };
}

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="py-16 text-center">
      <EmptyArt name="lost" className="mx-auto mb-4 h-28 w-28" />
      {/* The page's heading: "404" on screen, the page title for screen readers too. */}
      <h1 className="font-display text-6xl font-semibold">
        <span className="sr-only">{t('notFound.title')}: </span>404
      </h1>
      <p className="muted mx-auto mt-3 max-w-prose text-base">{t('notFound.text')}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link href="/" className="btn-primary">
          {t('nav.dashboard')}
        </Link>
        <Link href="/transactions" className="btn-ghost">
          {t('nav.transactions')}
        </Link>
      </div>
    </div>
  );
}
