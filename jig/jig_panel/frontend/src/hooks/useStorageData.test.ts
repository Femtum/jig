import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyPollOutcome,
  isRunBoundary,
  mergeRows,
  pollRows,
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    });
  });

  it("stops waiting for an answer when the first live poll fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 0 },
    });
  });

  it("keeps waiting for an answer when the first poll of the finished runs fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      tag: null,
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
      tags: { live: null, all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 4, all: 1 },
    });
  });

  it("keeps a live error when only the finished runs answer", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      tags: { live: null, all: null },
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 4,
      tag: null,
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 2, all: 5 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 3,
      tag: null,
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
      tags: { live: null, all: null },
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
      tags: { live: null, all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      tag: null,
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
      tags: { live: null, all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    });
  });
});

describe("applyPollOutcome with tags", () => {
  it("keeps the live run it holds when the server says it did not change", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a1"', all: null },
      liveError: new Error("timeout"),
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      unchanged: true,
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a1"', all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 4, all: 1 },
    });
  });

  it("keeps the finished runs it holds when the server says they did not change", () => {
    const state: JsonPollState = {
      historyRows: [
        { id: "old", key: "old", value: { rev: "1", summary: true }, doc: { _id: "old" } },
      ],
      liveRows: [],
      tags: { live: null, all: '"b7"' },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "all",
      sentOrder: 4,
      unchanged: true,
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [
        { id: "old", key: "old", value: { rev: "1", summary: true }, doc: { _id: "old" } },
      ],
      liveRows: [],
      tags: { live: null, all: '"b7"' },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 4 },
    });
  });

  it("holds the tag that came with new rows", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "2" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a1"', all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 3, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 4,
      rows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      tag: '"a2"',
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a2"', all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 4, all: 1 },
    });
  });

  it("ignores an unchanged answer to an older poll", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a2"', all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    };
    const outcome: PollOutcome = {
      scope: "live",
      sentOrder: 5,
      unchanged: true,
    };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [
        { id: "live", key: "live", value: { rev: "3" }, doc: { _id: "live" } },
      ],
      tags: { live: '"a2"', all: null },
      liveError: null,
      hasAnswered: true,
      lastSentOrder: { live: 6, all: 1 },
    });
  });
});

describe("pollRows", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the tag of the rows held, and says unchanged when the server answers 304", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 304 }));
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await pollRows("live", '"a1"', 7);

    expect(outcome).toEqual({ scope: "live", sentOrder: 7, unchanged: true });
    expect(fetchMock).toHaveBeenCalledWith("/api/json_data?scope=live", {
      cache: "no-store",
      headers: { "If-None-Match": '"a1"' },
    });
  });

  it("sends no tag before it holds rows, and keeps the tag of the rows it gets", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            rows: [{ id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } }],
            total_rows: 1,
          }),
          { status: 200, headers: { ETag: '"a1"' } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await pollRows("live", null, 1);

    expect(outcome).toEqual({
      scope: "live",
      sentOrder: 1,
      rows: [{ id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } }],
      tag: '"a1"',
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/json_data?scope=live", {
      cache: "no-store",
      headers: {},
    });
  });

  it("reports the error the server gives", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: "JSON storage not configured", rows: [], total_rows: 0 }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await pollRows("all", null, 2);

    expect(outcome).toEqual({
      scope: "all",
      sentOrder: 2,
      error: new Error("JSON storage not configured"),
    });
  });

  it("reports a failed request", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await pollRows("live", '"a1"', 3);

    expect(outcome).toEqual({
      scope: "live",
      sentOrder: 3,
      error: new TypeError("Failed to fetch"),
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
