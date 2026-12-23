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

describe("TestData progress", () => {
  test(`given a case 213 frames through 400,
 when the case is drawn,
 then its row tells the count`, () => {
    const progress = { label: "Frames acquired", done: 213, total: 400 };

    render(
      <I18nextProvider i18n={i18n}>
        <TestData
          msg={null}
          assertion_msg={null}
          testSuiteIndex={0}
          testCaseIndex={0}
          progress={progress}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText("213 / 400")).toBeInTheDocument();
  });

  test(`given a case that counts nothing,
 when the case is drawn,
 then its row has no bar`, () => {
    const progress = null;

    render(
      <I18nextProvider i18n={i18n}>
        <TestData
          msg={null}
          assertion_msg={null}
          testSuiteIndex={0}
          testCaseIndex={0}
          progress={progress}
        />
      </I18nextProvider>,
    );

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
