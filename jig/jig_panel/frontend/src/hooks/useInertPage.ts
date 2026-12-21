// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { useEffect } from "react";

export const HEADER_ID = "panel-header";
/** The routed page, apart from the step panel and the messages beside it. */
export const PAGE_ID = "panel-page";

/**
 * Takes the header and the page out of reach of the keyboard and the pointer
 * while a view covers them, leaving the step panel reachable.
 * @param {boolean} isCovered - Whether a view covers the header and the page.
 */
export function useInertPage(isCovered: boolean): void {
  useEffect(() => {
    if (!isCovered) {
      return undefined;
    }
    const covered = [HEADER_ID, PAGE_ID]
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    covered.forEach((element) => element.setAttribute("inert", ""));
    return () => covered.forEach((element) => element.removeAttribute("inert"));
  }, [isCovered]);
}
