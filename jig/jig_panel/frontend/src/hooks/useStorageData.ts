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

const runTimes = (liveRows: StorageRow[]): string =>
  liveRows
    .map((row) => `${row.id}:${row.doc?.start_time}:${row.doc?.stop_time}`)
    .join("|");

// A run starting or stopping is when the finished runs change: the stopped
// run is stored as a new document, and the next start overwrites the live one.
export const isRunBoundary = (
  previousLiveRows: StorageRow[],
  liveRows: StorageRow[],
): boolean => runTimes(previousLiveRows) !== runTimes(liveRows);

export type PollScope = "live" | "all";

export type PollOutcome = { scope: PollScope; sentOrder: number } & (
  | { rows: StorageRow[] }
  | { error: Error }
);

export interface JsonPollState {
  historyRows: StorageRow[];
  liveRows: StorageRow[];
  liveError: Error | null;
  hasAnswered: boolean;
  lastSentOrder: Record<PollScope, number>;
}

export const INITIAL_JSON_POLL_STATE: JsonPollState = {
  historyRows: [],
  liveRows: [],
  liveError: null,
  hasAnswered: false,
  lastSentOrder: { live: 0, all: 0 },
};

export const applyPollOutcome = (
  state: JsonPollState,
  outcome: PollOutcome,
): JsonPollState => {
  // Polls overlap on a slow link, and an older one can answer last: its rows
  // must not replace those of a poll sent after it.
  if (outcome.sentOrder < state.lastSentOrder[outcome.scope]) {
    return state;
  }
  // Only a failed live poll fails the storage. The panel works from the live
  // document, and the error view would close the dialog a test is waiting on.
  if ("error" in outcome && outcome.scope === "all") {
    return state;
  }
  const answered = {
    ...state,
    hasAnswered: true,
    lastSentOrder: { ...state.lastSentOrder, [outcome.scope]: outcome.sentOrder },
  };
  if ("error" in outcome) {
    return { ...answered, liveError: outcome.error };
  }
  return outcome.scope === "live"
    ? { ...answered, liveRows: outcome.rows, liveError: null }
    : { ...answered, historyRows: outcome.rows };
};

/**
 * Custom hook to fetch data from either JSON storage or CouchDB
 * Automatically detects storage type and uses appropriate method
 */
export const useStorageData = (): StorageData => {
  const [storageType, setStorageType] = React.useState<string | null>(null);
  const [jsonPoll, setJsonPoll] = React.useState(INITIAL_JSON_POLL_STATE);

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
  // second, the finished runs every few seconds and whenever a run starts or
  // stops. Asking for everything twice a second sends every past run each
  // time, which stalls a phone on Wi-Fi.
  React.useEffect(() => {
    if (storageType !== "json") return;

    let lastLiveRows: StorageRow[] | null = null;
    let sentCount = 0;

    const settle = (outcome: PollOutcome) => {
      if ("error" in outcome && outcome.scope === "all") {
        console.error("Failed to fetch the finished runs:", outcome.error);
      }
      setJsonPoll((state) => applyPollOutcome(state, outcome));
      if ("rows" in outcome && outcome.scope === "live") {
        refreshHistoryAtRunBoundary(outcome.rows);
      }
    };

    const refreshHistoryAtRunBoundary = (liveRows: StorageRow[]) => {
      const isBoundary =
        lastLiveRows !== null && isRunBoundary(lastLiveRows, liveRows);
      lastLiveRows = liveRows;
      if (isBoundary) {
        fetchRows("all");
      }
    };

    const fetchRows = (scope: PollScope) => {
      sentCount += 1;
      const sentOrder = sentCount;
      fetch(`/api/json_data?scope=${scope}`)
        .then((res) => res.json())
        .then((data: JsonDataResponse) =>
          settle(
            data.error
              ? { scope, sentOrder, error: new Error(data.error) }
              : { scope, sentOrder, rows: data.rows },
          ),
        )
        .catch((error) => settle({ scope, sentOrder, error }));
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

  const jsonRows = React.useMemo(
    () => mergeRows(jsonPoll.historyRows, jsonPoll.liveRows),
    [jsonPoll.historyRows, jsonPoll.liveRows],
  );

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
    const jsonLoading = !jsonPoll.hasAnswered;
    return {
      rows: jsonRows,
      state: jsonPoll.liveError ? "error" : jsonLoading ? "loading" : "done",
      loading: jsonLoading,
      error: jsonPoll.liveError,
    };
  }

  // Default to CouchDB
  return pouchDbData;
};
