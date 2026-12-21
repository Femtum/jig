// Copyright (c) 2025 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { useAllDocs } from "use-pouchdb";

type StorageState = "loading" | "done" | "error";

export interface StorageRow {
  id: string;
  key: string;
  /** `summary`: the row holds what the history list shows, not the whole run. */
  value: { rev: string; summary?: boolean };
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

/** An answer of the server: rows and their tag, the rows held still current, or an error. */
export type PollOutcome = { scope: PollScope; sentOrder: number } & (
  | { rows: StorageRow[]; tag: string | null }
  | { unchanged: true }
  | { error: Error }
);

export interface JsonPollState {
  historyRows: StorageRow[];
  liveRows: StorageRow[];
  /** Tag of the rows held for each scope, sent back so unchanged rows are not sent again. */
  tags: Record<PollScope, string | null>;
  liveError: Error | null;
  hasAnswered: boolean;
  lastSentOrder: Record<PollScope, number>;
}

export const INITIAL_JSON_POLL_STATE: JsonPollState = {
  historyRows: [],
  liveRows: [],
  tags: { live: null, all: null },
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
  const liveAnswered =
    outcome.scope === "live" ? { ...answered, liveError: null } : answered;
  if ("unchanged" in outcome) {
    return liveAnswered;
  }
  const tags = { ...state.tags, [outcome.scope]: outcome.tag };
  return outcome.scope === "live"
    ? { ...liveAnswered, tags, liveRows: outcome.rows }
    : { ...liveAnswered, tags, historyRows: outcome.rows };
};

const NOT_MODIFIED = 304;

/**
 * Asks for the rows of a scope, sending the tag of those held: the server
 * answers 304, without the rows, when none of them changed.
 * @param {PollScope} scope - Which rows.
 * @param {string | null} heldTag - Tag of the rows held, if any.
 * @param {number} sentOrder - Order of this poll among those sent.
 * @returns {Promise<PollOutcome>} What the server answered.
 */
export const pollRows = async (
  scope: PollScope,
  heldTag: string | null,
  sentOrder: number,
): Promise<PollOutcome> => {
  try {
    const response = await fetch(`/api/json_data?scope=${scope}`, {
      cache: "no-store",
      headers: heldTag ? { "If-None-Match": heldTag } : {},
    });
    if (response.status === NOT_MODIFIED) {
      return { scope, sentOrder, unchanged: true };
    }
    const data: JsonDataResponse = await response.json();
    return data.error
      ? { scope, sentOrder, error: new Error(data.error) }
      : { scope, sentOrder, rows: data.rows, tag: response.headers.get("ETag") };
  } catch (error) {
    return { scope, sentOrder, error: error as Error };
  }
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

    let pollState = INITIAL_JSON_POLL_STATE;
    let sentCount = 0;

    const settle = (outcome: PollOutcome) => {
      if ("error" in outcome && outcome.scope === "all") {
        console.error("Failed to fetch the finished runs:", outcome.error);
      }
      const previous = pollState;
      pollState = applyPollOutcome(previous, outcome);
      setJsonPoll(pollState);
      // The first live answer is no boundary: the first full poll is as recent.
      const hadLiveAnswer = previous.lastSentOrder.live > 0;
      if (hadLiveAnswer && isRunBoundary(previous.liveRows, pollState.liveRows)) {
        fetchRows("all");
      }
    };

    const fetchRows = (scope: PollScope) => {
      sentCount += 1;
      void pollRows(scope, pollState.tags[scope], sentCount).then(settle);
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
