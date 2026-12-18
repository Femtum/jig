// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { describe, expect, test } from "vitest";

import { panelMeasurements } from "./caseMeasurements";

describe("panelMeasurements", () => {
  test(`given a measurement stored before the display flag,
 when the panel picks the measurements it shows,
 then it shows it`, () => {
    const measurements = [
      { type: "numeric", name: "Pulse rate", value: 99.8, result: true },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([
      { type: "numeric", name: "Pulse rate", value: 99.8, result: true },
    ]);
  });

  test(`given a measurement the test shows,
 when the panel picks the measurements it shows,
 then it shows it`, () => {
    const measurements = [
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        result: true,
        is_shown_in_panel: true,
      },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        result: true,
        is_shown_in_panel: true,
      },
    ]);
  });

  test(`given a hidden measurement that passed,
 when the panel picks the measurements it shows,
 then it leaves it out`, () => {
    const measurements = [
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        result: true,
        is_shown_in_panel: false,
      },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([]);
  });

  test(`given a hidden measurement held to no limit,
 when the panel picks the measurements it shows,
 then it leaves it out`, () => {
    const measurements = [
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        is_shown_in_panel: false,
      },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([]);
  });

  test(`given a hidden measurement that failed,
 when the panel picks the measurements it shows,
 then it shows it all the same`, () => {
    const measurements = [
      {
        type: "numeric",
        name: "Pulse rate",
        value: 97,
        result: false,
        is_shown_in_panel: false,
      },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([
      {
        type: "numeric",
        name: "Pulse rate",
        value: 97,
        result: false,
        is_shown_in_panel: false,
      },
    ]);
  });

  test(`given shown and hidden measurements,
 when the panel picks the measurements it shows,
 then it keeps the order of those it shows`, () => {
    const measurements = [
      { type: "string", value: "Every emission as asked", result: true },
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        result: true,
        is_shown_in_panel: false,
      },
      {
        type: "numeric",
        name: "Pulse energy",
        value: 3.1,
        result: false,
        is_shown_in_panel: false,
      },
    ];

    const shown = panelMeasurements(measurements);

    expect(shown).toEqual([
      { type: "string", value: "Every emission as asked", result: true },
      {
        type: "numeric",
        name: "Pulse energy",
        value: 3.1,
        result: false,
        is_shown_in_panel: false,
      },
    ]);
  });
});
