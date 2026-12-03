// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { describe, expect, it } from "vitest";

import { runTitle } from "./runTitle";

const CONFIGURATIONS = ["Installation", "FAT and SAT"];

describe("runTitle", () => {
  it.each([
    [
      "Femtum Platform E2E Installation",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "Installation", project: "Femtum Platform E2E" },
    ],
    [
      "Femtum Platform E2E FAT and SAT Manual mode",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "FAT and SAT Manual mode", project: "Femtum Platform E2E" },
    ],
    [
      "Femtum Platform E2E Manual mode",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "Femtum Platform E2E Manual mode", project: null },
    ],
    [
      "Femtum Platform E2E Installations",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "Femtum Platform E2E Installations", project: null },
    ],
    [
      "Femtum Platform E2E",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "Femtum Platform E2E", project: null },
    ],
    [
      "Femtum Platform E2E Installation",
      "Femtum Platform E2E",
      [],
      { title: "Femtum Platform E2E Installation", project: null },
    ],
    [
      "Another bench Installation",
      "Femtum Platform E2E",
      CONFIGURATIONS,
      { title: "Another bench Installation", project: null },
    ],
    [
      "Femtum Platform E2E Installation",
      undefined,
      CONFIGURATIONS,
      { title: "Femtum Platform E2E Installation", project: null },
    ],
  ])("titles %j of project %j", (runName, projectName, configurationNames, expected) => {
    expect(runTitle(runName, projectName, configurationNames)).toEqual(expected);
  });
});
