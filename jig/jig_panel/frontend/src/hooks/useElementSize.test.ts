// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useElementSize } from "./useElementSize";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useElementSize", () => {
  test(`given no element yet,
 when the size is read,
 then it is zero`, () => {
    const element = null;

    const { result } = renderHook(() => useElementSize(element));

    expect(result.current).toEqual({ width: 0, height: 0 });
  });

  test(`given an element 642 px wide and 624 px high,
 when it is measured,
 then its size is read`, () => {
    const element = document.createElement("div");
    Object.defineProperty(element, "clientWidth", { value: 642, configurable: true });
    Object.defineProperty(element, "clientHeight", { value: 624, configurable: true });

    const { result } = renderHook(() => useElementSize(element));

    expect(result.current).toEqual({ width: 642, height: 624 });
  });

  test(`given a measured element narrowed from 1132 px to 642 px,
 when it reports its resize,
 then the new width is read`, () => {
    let reportResize = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          reportResize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const element = document.createElement("div");
    Object.defineProperty(element, "clientWidth", { value: 1132, configurable: true });
    Object.defineProperty(element, "clientHeight", { value: 624, configurable: true });
    const { result } = renderHook(() => useElementSize(element));
    Object.defineProperty(element, "clientWidth", { value: 642, configurable: true });

    act(() => reportResize());

    expect(result.current).toEqual({ width: 642, height: 624 });
  });
});
