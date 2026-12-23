import type { ReactNode } from 'react';

/**
 * Small line drawings for empty states. One stroke weight and two colours, both tokens: the line takes the muted text
 * colour, and one shape per drawing takes a wash of the palette's accent, so every palette and theme draws them.
 */
export type EmptyArtName = 'transactions' | 'goals' | 'notifications' | 'reports' | 'rules' | 'lost';

const WASH = { fill: 'rgb(var(--accent) / 0.16)' };
const ACCENT = { stroke: 'rgb(var(--accent))' };

const ART: Record<EmptyArtName, ReactNode> = {
  // A receipt with nothing printed on it yet, a coin beside it.
  transactions: (
    <>
      <path d="M26 14h36v62l-6-4-6 4-6-4-6 4-6-4-6 4z" style={WASH} />
      <path d="M32 26h18M32 34h24M32 42h12" strokeDasharray="2 5" />
      <circle cx="70" cy="66" r="10" style={ACCENT} />
      <path d="M70 61v10M67 64h5a2 2 0 010 4h-4" style={ACCENT} />
    </>
  ),
  // A jar with a coin about to drop in.
  goals: (
    <>
      <path d="M30 36h36v34a8 8 0 01-8 8H38a8 8 0 01-8-8z" style={WASH} />
      <path d="M28 30h40v6H28z" />
      <path d="M38 30v-4h20v4" />
      <path d="M30 60h36" strokeDasharray="2 5" />
      <circle cx="48" cy="14" r="6" style={ACCENT} />
      <path d="M48 22v4" style={ACCENT} />
    </>
  ),
  // A bell at rest.
  notifications: (
    <>
      <path d="M30 64V44a18 18 0 0136 0v20l6 6H24z" style={WASH} />
      <path d="M42 76a6 6 0 0012 0" />
      <path d="M48 20v6" />
      <path d="M72 22h8l-8 8h8" style={ACCENT} />
    </>
  ),
  // Axes whose bars have not been drawn yet.
  reports: (
    <>
      <path d="M18 78h62M18 78V18" />
      <rect x="26" y="56" width="10" height="22" style={WASH} />
      <path d="M44 46h10v32M62 32h10v46" strokeDasharray="3 4" />
      <path d="M26 44l14-10 12 6 18-16" style={ACCENT} />
    </>
  ),
  // One stream sorted into two trays.
  rules: (
    <>
      <path d="M48 14v24M48 38L28 58M48 38l20 20" />
      <path d="M16 62h24v14H16zM56 62h24v14H56z" style={WASH} />
      <circle cx="48" cy="14" r="4" style={ACCENT} />
    </>
  ),
  // A folded map whose dashed route ends off the page.
  lost: (
    <>
      <path d="M14 24l22-8 24 8 22-8v56l-22 8-24-8-22 8z" style={WASH} />
      <path d="M36 16v56M60 24v56" />
      <path d="M22 60c8-2 10-14 20-16s14 8 22 2" strokeDasharray="3 4" style={ACCENT} />
      <path d="M68 36l8 8M76 36l-8 8" style={ACCENT} />
    </>
  ),
};

export function EmptyArt({ name, className = 'h-20 w-20' }: { name: EmptyArtName; className?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      className={`text-subtle ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {ART[name]}
    </svg>
  );
}
