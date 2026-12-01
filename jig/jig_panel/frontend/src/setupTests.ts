// Copyright (c) 2024 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

// Registers the jest-dom matchers on vitest's expect, so tests can assert with
// expect(element).toHaveTextContent(/react/i) and friends.
import "@testing-library/jest-dom/vitest";

// Node 25 defines a global `localStorage` of its own, `undefined` unless Node
// runs with `--localstorage-file`, and it hides the storage jsdom provides, so
// every test touching localStorage fails there while passing on Node 20 (CI).
// Put jsdom's storage back; on Node versions without the clash this is a no-op.
declare const jsdom: { window: Window } | undefined;
if (typeof jsdom !== "undefined") {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    if (!globalThis[name]) {
      Object.defineProperty(globalThis, name, {
        value: jsdom.window[name],
        configurable: true,
        writable: true,
      });
    }
  }
}
