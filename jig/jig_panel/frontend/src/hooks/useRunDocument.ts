// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";

import type { StorageRow } from "@/hooks/useStorageData";
import type { TestRunI } from "@/jig_test_view/SuiteList";

export type RunDocument =
  | { state: "loading" }
  | { state: "done"; run: TestRunI }
  | { state: "error"; error: Error };

/**
 * Where the panel asks for one stored document, whole.
 * @param {string} id - The document id.
 * @returns {string} Its URL on the panel server.
 */
export const runDocumentUrl = (id: string): string =>
  `/api/json_data/${encodeURIComponent(id)}`;

/**
 * The whole document of a stored run. A row that holds it is read as is; a
 * summary row, which is how JSON storage lists a finished run, is fetched
 * once, when the run is opened.
 * @param {StorageRow} row - The run's row.
 * @returns {RunDocument} The run, or why it is not there yet.
 */
export function useRunDocument(row: StorageRow): RunDocument {
  const isSummary = row.value.summary === true;
  const [fetched, setFetched] = React.useState<{ id: string; document: RunDocument }>();

  React.useEffect(() => {
    if (!isSummary) {
      return undefined;
    }
    let isCurrent = true;
    const settle = (document: RunDocument) => {
      if (isCurrent) {
        setFetched({ id: row.id, document });
      }
    };
    fetch(runDocumentUrl(row.id))
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`${response.status} ${response.statusText}`);
        }
        const whole: StorageRow = await response.json();
        settle({ state: "done", run: whole.doc as TestRunI });
      })
      .catch((error: Error) => settle({ state: "error", error }));
    return () => {
      isCurrent = false;
    };
  }, [isSummary, row.id]);

  if (!isSummary) {
    return { state: "done", run: row.doc as TestRunI };
  }
  return fetched?.id === row.id ? fetched.document : { state: "loading" };
}
