// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import isEqual from "lodash/isEqual";
import { useState } from "react";

export interface KeptValue<T> {
  value: T;
  /** Counts the contents the value has had, from 1. */
  revision: number;
}

/**
 * The value of the last render while this one's holds the same content.
 *
 * The run document is read again twice a second, as new objects each time:
 * what is keyed on a value's identity would be redone at every poll.
 * @param {T} value - The value of this render.
 * @returns {KeptValue<T>} The value kept, or this one once its content differs.
 */
export function useSameWhileEqual<T>(value: T): KeptValue<T> {
  const [kept, setKept] = useState<KeptValue<T>>({ value, revision: 1 });
  if (kept.value === value || isEqual(kept.value, value)) {
    return kept;
  }
  const changed = { value, revision: kept.revision + 1 };
  setKept(changed);
  return changed;
}
