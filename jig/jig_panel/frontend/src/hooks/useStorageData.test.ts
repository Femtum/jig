import { describe, expect, it } from "vitest";

import { mergeRows, type StorageRow } from "./useStorageData";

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
