// Copyright (c) 2025 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { useAllDocs } from "use-pouchdb";

type StorageState = "loading" | "done" | "error";

export interface StorageRow {
  id: string;
  key: string;
  value: { rev: string };
  doc: any;
}

interface StorageData {
  rows: StorageRow[];
  state: StorageState;
  loading: boolean;
  error: Error | null;
}

interface StorageTypeResponse {
  storage_type: string;
}

interface JsonDataResponse {
  rows: StorageRow[];
  total_rows: number;
  error?: string;
}

const LIVE_POLL_INTERVAL_MS = 500;
const HISTORY_POLL_INTERVAL_MS = 5000;

/**
 * Every row of the last full poll, with the live rows of the latest poll in
 * place of their older copies.
 * @param {StorageRow[]} historyRows - Rows of the last full poll.
 * @param {StorageRow[]} liveRows - Rows of the last live poll.
 * @returns {StorageRow[]} The merged rows.
 */
export const mergeRows = (
  historyRows: StorageRow[],
  liveRows: StorageRow[],
): StorageRow[] => {
  const liveIds = new Set(liveRows.map((row) => row.id));
  return [...historyRows.filter((row) => !liveIds.has(row.id)), ...liveRows];
};

/**
 * Custom hook to fetch data from either JSON storage or CouchDB
 * Automatically detects storage type and uses appropriate method
 */
export const useStorageData = (): StorageData => {
  const [storageType, setStorageType] = React.useState<string | null>(null);
  const [jsonData, setJsonData] = React.useState<StorageRow[]>([]);
  const [jsonLoading, setJsonLoading] = React.useState(true);
  const [jsonError, setJsonError] = React.useState<Error | null>(null);

  // Fetch storage type on mount
  React.useEffect(() => {
    fetch("/api/storage_type")
      .then((res) => res.json())
      .then((data: StorageTypeResponse) => {
        setStorageType(data.storage_type);
      })
      .catch((err) => {
        console.error("Failed to fetch storage type:", err);
        setStorageType("couchdb"); // Default to CouchDB
      });
  }, []);

  // For JSON storage, poll the API endpoint: the run in progress twice a
  // second, the finished runs every few seconds. Asking for everything twice
  // a second sends every past run each time, which stalls a phone on Wi-Fi.
  React.useEffect(() => {
    if (storageType !== "json") return;

    let historyRows: StorageRow[] = [];
    let liveRows: StorageRow[] = [];
    const publish = () => setJsonData(mergeRows(historyRows, liveRows));

    const fetchRows = (scope: "live" | "all") => {
      fetch(`/api/json_data?scope=${scope}`)
        .then((res) => res.json())
        .then((data: JsonDataResponse) => {
          if (data.error) {
            setJsonError(new Error(data.error));
            setJsonLoading(false);
            return;
          }
          if (scope === "all") {
            historyRows = data.rows;
          } else {
            liveRows = data.rows;
          }
          publish();
          setJsonLoading(false);
          setJsonError(null);
        })
        .catch((err) => {
          setJsonError(err);
          setJsonLoading(false);
        });
    };

    fetchRows("all");
    const liveInterval = setInterval(
      () => fetchRows("live"),
      LIVE_POLL_INTERVAL_MS,
    );
    const historyInterval = setInterval(
      () => fetchRows("all"),
      HISTORY_POLL_INTERVAL_MS,
    );

    return () => {
      clearInterval(liveInterval);
      clearInterval(historyInterval);
    };
  }, [storageType]);

  // For CouchDB, use the existing PouchDB hook
  const pouchDbData = useAllDocs({
    include_docs: true,
  });

  // Return appropriate data based on storage type
  if (storageType === null) {
    // Still detecting storage type
    return {
      rows: [],
      state: "loading",
      loading: true,
      error: null,
    };
  }

  if (storageType === "json") {
    return {
      rows: jsonData,
      state: jsonError ? "error" : jsonLoading ? "loading" : "done",
      loading: jsonLoading,
      error: jsonError,
    };
  }

  // Default to CouchDB
  return pouchDbData;
};
