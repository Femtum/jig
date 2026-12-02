import { describe, expect, it } from "vitest";

import {
  applyPollOutcome,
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
    };
    const outcome: PollOutcome = { scope: "all", error: new Error("timeout") };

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
    };
    const outcome: PollOutcome = { scope: "live", error: new Error("timeout") };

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
    });
  });

  it("stops waiting for an answer when the first live poll fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
    };
    const outcome: PollOutcome = { scope: "live", error: new Error("timeout") };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [],
      liveError: new Error("timeout"),
      hasAnswered: true,
    });
  });

  it("keeps waiting for an answer when the first poll of the finished runs fails", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
    };
    const outcome: PollOutcome = { scope: "all", error: new Error("timeout") };

    const next = applyPollOutcome(state, outcome);

    expect(next).toEqual({
      historyRows: [],
      liveRows: [],
      liveError: null,
      hasAnswered: false,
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
    };
    const outcome: PollOutcome = {
      scope: "live",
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
    });
  });

  it("keeps a live error when only the finished runs answer", () => {
    const state: JsonPollState = {
      historyRows: [],
      liveRows: [],
      liveError: new Error("timeout"),
      hasAnswered: true,
    };
    const outcome: PollOutcome = {
      scope: "all",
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
    });
  });
});
