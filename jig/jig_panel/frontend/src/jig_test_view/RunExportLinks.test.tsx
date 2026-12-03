// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { RunExportLinks } from "./RunExportLinks";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    history: { exportReport: "PDF report", exportData: "Data (.zip)" },
  });
});

afterEach(() => {
  cleanup();
});

describe("RunExportLinks", () => {
  it("offers the report and the data of a finished run as downloads", () => {
    const runId = "1796156919811";

    render(
      <I18nextProvider i18n={i18n}>
        <RunExportLinks runId={runId} />
      </I18nextProvider>,
    );

    expect(
      screen
        .getAllByRole("link")
        .map((link) => [
          link.textContent,
          link.getAttribute("href"),
          link.hasAttribute("download"),
        ]),
    ).toEqual([
      ["PDF report", "/api/runs/1796156919811/report.pdf", true],
      ["Data (.zip)", "/api/runs/1796156919811/export.zip", true],
    ]);
  });

  it("offers nothing for the run in progress", () => {
    const runId = "localhost_8000";

    render(
      <I18nextProvider i18n={i18n}>
        <RunExportLinks runId={runId} />
      </I18nextProvider>,
    );

    expect(screen.queryAllByRole("link")).toEqual([]);
  });

  it("offers nothing for a report kept in CouchDB", () => {
    const runId = "0198f3a2-7c41-7d3e-9a55-2f6c1b0e4d77";

    render(
      <I18nextProvider i18n={i18n}>
        <RunExportLinks runId={runId} />
      </I18nextProvider>,
    );

    expect(screen.queryAllByRole("link")).toEqual([]);
  });
});
