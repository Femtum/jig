// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { useEffect } from "react";

/** The routed page, apart from the step panel and the messages beside it. */
export const PAGE_ID = "panel-page";

/**
 * Takes the page out of reach of the keyboard and the pointer while a view
 * covers it, leaving the step panel reachable.
 * @param {boolean} isCovered - Whether a view covers the page.
 */
export function useInertPage(isCovered: boolean): void {
  useEffect(() => {
    const page = document.getElementById(PAGE_ID);
    if (!isCovered || !page) {
      return undefined;
    }
    page.setAttribute("inert", "");
    return () => page.removeAttribute("inert");
  }, [isCovered]);
}
