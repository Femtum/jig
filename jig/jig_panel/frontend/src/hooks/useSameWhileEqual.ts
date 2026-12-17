// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import isEqual from "lodash/isEqual";
import { useState } from "react";

/**
 * The value of the last render while this one's holds the same content.
 *
 * The run document is read again twice a second, as new objects each time:
 * what is keyed on a value's identity would be redone at every poll.
 * @param {T} value - The value of this render.
 * @returns {T} The value kept, or this one once its content differs.
 */
export function useSameWhileEqual<T>(value: T): T {
  const [kept, setKept] = useState(value);
  if (kept === value || isEqual(kept, value)) {
    return kept;
  }
  setKept(value);
  return value;
}
