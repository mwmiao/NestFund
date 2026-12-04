'use client';

import { useEffect } from 'react';

/**
 * Brings the "Delete all data" section into view, because Next.js loses the `#reset` anchor: on a page load or a link click the
 * scroll is spent on the loading skeleton (`app/loading.tsx`) before the section exists, and a server action redirect drops the
 * hash from the URL. `refused` covers that second case. Render it inside the section, so it only runs once the section is there.
 */
export function ScrollToReset({ refused }: { refused: boolean }) {
  useEffect(() => {
    if (refused || window.location.hash === '#reset') document.getElementById('reset')?.scrollIntoView();
  }, [refused]);
  return null;
}
