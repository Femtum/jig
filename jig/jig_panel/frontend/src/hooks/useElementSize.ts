// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { useEffect, useState } from "react";

export interface ElementSize {
  width: number;
  height: number;
}

const UNMEASURED: ElementSize = { width: 0, height: 0 };

/**
 * The inner size of an element, padding included, kept up as it changes.
 *
 * Takes the element rather than a ref so that one mounted later, inside a
 * dialog for instance, is measured as soon as it appears.
 * @param {HTMLElement | null} element - The element to measure, null while unmounted.
 * @returns {ElementSize} Its last measured size; zero until measured.
 */
export function useElementSize(element: HTMLElement | null): ElementSize {
  const [size, setSize] = useState(UNMEASURED);

  useEffect(() => {
    if (!element) {
      return undefined;
    }
    const measure = () =>
      setSize((current) =>
        current.width === element.clientWidth && current.height === element.clientHeight
          ? current
          : { width: element.clientWidth, height: element.clientHeight },
      );
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return size;
}
