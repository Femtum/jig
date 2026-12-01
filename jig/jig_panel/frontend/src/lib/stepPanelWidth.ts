// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** Where the operator's chosen width of the step panel is remembered. */
export const STEP_PANEL_WIDTH_KEY = "jig.stepPanelWidth";

export const DEFAULT_STEP_PANEL_WIDTH = 544;
export const MIN_STEP_PANEL_WIDTH = 320;
/** The page beside the panel keeps at least this share of the window. */
const MAX_SHARE_OF_WINDOW = 0.75;

/**
 * A width the panel may take in a window of the given width.
 * @param {number} width - The width asked for, in pixels.
 * @param {number} windowWidth - The window's width, in pixels.
 * @returns {number} The width, within the allowed range.
 */
export function clampPanelWidth(width: number, windowWidth: number): number {
  const widest = Math.max(MIN_STEP_PANEL_WIDTH, windowWidth * MAX_SHARE_OF_WINDOW);
  return Math.round(Math.min(Math.max(width, MIN_STEP_PANEL_WIDTH), widest));
}

/**
 * The width last chosen, or the default; storage may be unavailable.
 * @returns {number} The width, in pixels.
 */
export function readPanelWidth(): number {
  try {
    const stored = Number(localStorage.getItem(STEP_PANEL_WIDTH_KEY));
    return stored > 0 ? stored : DEFAULT_STEP_PANEL_WIDTH;
  } catch {
    return DEFAULT_STEP_PANEL_WIDTH;
  }
}

/**
 * Remember the width chosen, for the next step and the next visit.
 * @param {number} width - The width, in pixels.
 */
export function savePanelWidth(width: number): void {
  try {
    localStorage.setItem(STEP_PANEL_WIDTH_KEY, String(width));
  } catch {
    // A browser refusing storage keeps the default next time.
  }
}
