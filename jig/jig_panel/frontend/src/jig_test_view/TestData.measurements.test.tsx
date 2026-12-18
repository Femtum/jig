// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import TestData from "./TestData";

vi.mock("react-plotly.js", () => ({ default: () => null }));

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
});

afterEach(cleanup);

describe("TestData measurements", () => {
  test(`given a shown measurement and a hidden one that passed,
 when the case is drawn,
 then only the shown one is a tag`, () => {
    const measurements = [
      { type: "string", value: "Every emission as asked", result: true },
      {
        type: "numeric",
        name: "Pulse rate",
        value: 99.8,
        unit: "kHz",
        result: true,
        is_shown_in_panel: false,
      },
    ];

    render(
      <I18nextProvider i18n={i18n}>
        <TestData
          msg={null}
          assertion_msg={null}
          testSuiteIndex={0}
          testCaseIndex={0}
          measurements={measurements}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText("Every emission as asked")).toBeInTheDocument();
    expect(screen.queryByText(/Pulse rate/)).not.toBeInTheDocument();
  });

  test(`given a hidden measurement that failed,
 when the case is drawn,
 then it is a red tag`, () => {
    const measurements = [
      {
        type: "numeric",
        name: "Pulse rate",
        value: 97,
        unit: "kHz",
        operation: "gele",
        lower_limit: 99,
        upper_limit: 101,
        result: false,
        is_shown_in_panel: false,
      },
    ];

    render(
      <I18nextProvider i18n={i18n}>
        <TestData
          msg={null}
          assertion_msg={null}
          testSuiteIndex={0}
          testCaseIndex={0}
          measurements={measurements}
        />
      </I18nextProvider>,
    );

    const tag = screen.getByText(/Pulse rate: 97 kHz/).closest(".bp5-tag");
    expect(tag).toHaveClass("bp5-intent-danger");
  });
});
