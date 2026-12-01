// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/**
 * The operator's answer to the dialog a test waits on, as the server reads it.
 *
 * Unchanged from the modal dialog: `/api/confirm_dialog_box` takes the result
 * (`confirm`, or `passed` / `failed` for a pass/fail dialog) and the widget's
 * data, percent-encoded text for the single-value widgets and an object for a
 * form. So the Python side, `run_dialog_box`, is the same for every test.
 */

const HEX_BASE = 16;

export type DialogResult = "confirm" | "passed" | "failed";

/** What a widget answers: percent-encoded text, or a form's object. */
export type WidgetData = string | Record<string, unknown>;

/**
 * Encode text the way the server decodes it: every reserved character as %XX.
 * @param {string} text - What the operator typed or picked.
 * @returns {string} The encoded text.
 */
export const encodeText = (text: string): string =>
  encodeURIComponent(text).replace(
    /[!-'()*+,/:;<=>?@[\]^`{|}~]/g,
    (character) => "%" + character.charCodeAt(0).toString(HEX_BASE),
  );

/**
 * Send the answer; the waiting test resumes with it.
 * @param {DialogResult} result - Confirmed, passed or failed.
 * @param {WidgetData} data - The widget's answer.
 * @returns {Promise<void>} Resolves once the server took it.
 */
export async function sendAnswer(
  result: DialogResult,
  data: WidgetData,
): Promise<void> {
  const response = await fetch("/api/confirm_dialog_box", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ result, data }),
  });
  if (!response.ok) {
    throw new Error(`The answer was refused with status ${response.status}`);
  }
}

/**
 * Stop the run: what closing the old modal dialog did.
 * @returns {Promise<void>} Resolves once the server took the request.
 */
export async function stopRun(): Promise<void> {
  await fetch("/api/stop");
}
