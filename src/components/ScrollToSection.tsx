'use client';

import { useEffect } from 'react';

/**
 * Brings a section into view, because Next.js loses its `#id` anchor: on a page load or a link click the scroll is spent on
 * the loading skeleton (`app/loading.tsx`) before the section exists, and a server action redirect drops the hash from the
 * URL. `force` covers that second case, when the redirect's query says the answer is in this section. Render it inside the
 * section, so it only runs once the section is there.
 */
export function ScrollToSection({ id, force }: { id: string; force: boolean }) {
  useEffect(() => {
    if (force || window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView();
  }, [id, force]);
  return null;
}
