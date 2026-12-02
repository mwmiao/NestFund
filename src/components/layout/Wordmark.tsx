import Link from 'next/link';

/** Logo tile plus the serif wordmark. One component so the sidebar and the mobile header never drift apart. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`flex min-h-11 items-center gap-2.5 ${className}`}>
      <img src="/icon.svg" alt="" className="h-8 w-8 shrink-0" />
      <span className="font-display text-[1.2rem] font-semibold leading-none tracking-tight">
        Nest<span className="text-accent">Fund</span>
      </span>
    </Link>
  );
}
