import { describe, expect, it } from "vitest";

import {
  applyPollOutcome,
  isRunBoundary,
  mergeRows,
  type JsonPollState,
  type PollOutcome,
  type StorageRow,
} from "./useStorageData";

const row = (id: string, rev: string): StorageRow => ({
  id,
  key: id,
  value: { rev },
  doc: { _id: id },
});

describe("mergeRows", () => {
  it("keeps the finished runs and takes the live run from the live poll", () => {
    expect(
      mergeRows([row("old", "1"), row("live", "1")], [row("live", "2")]),
    ).toEqual([row("old", "1"), row("live", "2")]);
  });

  it("shows the live run before the first full poll has answered", () => {
    expect(mergeRows([], [row("live", "1")])).toEqual([row("live", "1")]);
  });
});

describe("applyPollOutcome", () => {
  it("keeps the live run on screen when the poll of the finished runs fails", () => {
    const state: JsonPollState = {
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 3,
      error: new Error("timeout"),
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 1 },
    });
  });

  it("fails the storage when the live poll fails, and keeps the rows it had", () => {
    const state: JsonPollState = {
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 3,
      error: new Error("timeout"),
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    });
  });

  it("stops waiting for an answer when the first live poll fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
      lastSentOrder: { live: 0, all: 0 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 2,
      error: new Error("timeout"),
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [],
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 0 },
    });
  });

  it("keeps waiting for an answer when the first poll of the finished runs fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
      lastSentOrder: { live: 0, all: 0 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 1,
      error: new Error("timeout"),
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
      lastSentOrder: { live: 0, all: 0 },
    });
  });

  it("clears the error once the live poll answers again", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      rows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 4, all: 1 },
    });
  });

  it("keeps a live error when only the finished runs answer", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 4,
      rows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [],
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 4 },
    });
  });

  it("ignores the finished runs of an older poll that answers after a newer one", () => {
    const state: JsonPollState = {
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 5 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 3,
      rows: [],
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [
        { id: "old", key: "old", value: { rev: "1" }, doc: { _id: "old" } },
      ],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 5 },
    });
  });

  it("ignores the live run of an older poll that answers after a newer one", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      rows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    });
  });
});

describe("isRunBoundary", () => {
  it("is a boundary when the live run stops", () => {
    const previousLiveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "1" },
        doc: { _id: "live", start_time: 100, stop_time: undefined },
      },
    ];
    const liveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "2" },
        doc: { _id: "live", start_time: 100, stop_time: 160 },
      },
    ];

    const isBoundary = isRunBoundary(previousLiveRows, liveRows);

    expect(isBoundary).toBe(true);
  });

  it("is a boundary when the next run starts", () => {
    const previousLiveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "2" },
        doc: { _id: "live", start_time: 100, stop_time: 160 },
      },
    ];
    const liveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "3" },
        doc: { _id: "live", start_time: 200, stop_time: undefined },
      },
    ];

    const isBoundary = isRunBoundary(previousLiveRows, liveRows);

    expect(isBoundary).toBe(true);
  });

  it("is a boundary when the live document appears", () => {
    const previousLiveRows: StorageRow[] = [];
    const liveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "1" },
        doc: { _id: "live", start_time: 100, stop_time: undefined },
      },
    ];

    const isBoundary = isRunBoundary(previousLiveRows, liveRows);

    expect(isBoundary).toBe(true);
  });

  it("is not a boundary while the same run goes on", () => {
    const previousLiveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "1" },
        doc: { _id: "live", start_time: 100, stop_time: undefined },
      },
    ];
    const liveRows: StorageRow[] = [
      {
        id: "live",
        key: "live",
        value: { rev: "2" },
        doc: { _id: "live", start_time: 100, stop_time: undefined },
      },
    ];

    const isBoundary = isRunBoundary(previousLiveRows, liveRows);

    expect(isBoundary).toBe(false);
  });
});
