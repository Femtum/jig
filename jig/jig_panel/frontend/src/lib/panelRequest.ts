// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/**
 * Send a request to the panel's server and read its JSON answer.
 * @param {string} url - The route.
 * @param {RequestInit} init - The method and body; a GET when left out.
 * @returns {Promise<T>} The answer.
 * @throws {Error} With the server's reason when it refuses.
 */
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail;
    throw new Error(
      typeof detail === "string" ? detail : `Request failed (${response.status})`,
    );
  }
  return body as T;
}

/**
 * A request carrying a JSON body.
 * @param {string} method - The HTTP method.
 * @param {unknown} body - What is sent.
 * @returns {RequestInit} The method, the header and the body.
 */
export const withJsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
