// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { describe, expect, test } from "vitest";

import { runningProgress } from "./caseProgress";

describe("runningProgress", () => {
  test.each([
    {
      status: "run",
      progress: { label: "Frames acquired", done: 213, total: 400 },
      shown: { label: "Frames acquired", done: 213, total: 400 },
    },
    { status: "run", progress: undefined, shown: null },
    { status: "run", progress: null, shown: null },
    {
      status: "failed",
      progress: { label: "Frames acquired", done: 213, total: 400 },
      shown: null,
    },
    {
      status: "stopped",
      progress: { label: "Frames acquired", done: 213, total: 400 },
      shown: null,
    },
  ])(
    `given a case $status holding $progress,
 when its progress is looked up,
 then it is $shown`,
    ({ status, progress, shown }) => {
      expect(runningProgress({ status, progress })).toEqual(shown);
    },
  );
});
