import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_STEP_PANEL_WIDTH,
  MIN_STEP_PANEL_WIDTH,
  clampPanelWidth,
  readPanelWidth,
  savePanelWidth,
} from "./stepPanelWidth";

afterEach(() => localStorage.clear());

describe("clampPanelWidth", () => {
  it("never makes the panel narrower than its minimum", () => {
    expect(clampPanelWidth(100, 1600)).toBe(MIN_STEP_PANEL_WIDTH);
  });

  it("leaves a quarter of the window to the page", () => {
    expect(clampPanelWidth(1500, 1600)).toBe(1200);
  });
});

describe("panel width storage", () => {
  it("starts at the default", () => {
    expect(readPanelWidth()).toBe(DEFAULT_STEP_PANEL_WIDTH);
  });

  it("remembers the width chosen", () => {
    savePanelWidth(700);

    expect(readPanelWidth()).toBe(700);
  });
});
