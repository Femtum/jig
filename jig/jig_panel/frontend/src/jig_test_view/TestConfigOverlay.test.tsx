// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import TestConfigOverlay from "./TestConfigOverlay";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    app: { testConfigurationSelector: "Select test configuration" },
  });
});

afterEach(() => {
  cleanup();
});

describe("TestConfigOverlay", () => {
  it("lists each configuration with its description", () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig={undefined}
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Select test configuration" }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["InstallationStep by step, on site", "BenchmarksLong studies"]);
  });

  it("answers with the configuration the operator chooses", async () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig={undefined}
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /Benchmarks/ }));

    expect(onSelect.mock.calls).toEqual([["Benchmarks"]]);
  });

  it("marks the current configuration and no other", () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig="Benchmarks"
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(
      screen
        .getByRole("button", { name: /Installation/ })
        .getAttribute("aria-current"),
    ).toBeNull();
    expect(
      screen
        .getByRole("button", { name: /Benchmarks/ })
        .getAttribute("aria-current"),
    ).toBe("true");
  });

  it("stays open on Escape while no configuration is current", async () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig={undefined}
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.keyboard("{Escape}");

    expect(onClose.mock.calls).toEqual([]);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("closes on Escape once a configuration is current", async () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig="Benchmarks"
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.keyboard("{Escape}");

    expect(onClose.mock.calls).toEqual([[]]);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeNull();
  });

  it("refuses a choice while a test is running, and says why", () => {
    const testConfigs = [
      { name: "Installation", description: "Step by step, on site" },
      { name: "Benchmarks", description: "Long studies" },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig="Benchmarks"
          isTestRunning={true}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(screen.getByRole("alert").textContent).toBe(
      "Cannot change configuration while test is running",
    );
    expect(
      screen
        .getByRole("button", { name: /Installation/ })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: /Benchmarks/ })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("says so when no configuration is declared", () => {
    const testConfigs: { name: string; description?: string }[] = [];
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <TestConfigOverlay
          isOpen={true}
          testConfigs={testConfigs}
          currentConfig={undefined}
          isTestRunning={false}
          onSelect={onSelect}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText("No test configurations available")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });
});
