// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { useSameWhileEqual } from "./useSameWhileEqual";

describe("useSameWhileEqual", () => {
  test(`given a value holding the same content as the last one,
 when it is rendered again,
 then the last one is returned, at the same revision`, () => {
    const first = [{ x_data: [0, 1], y_data: [0.2, 0.4], marker_name: "1 mm/s" }];
    const second = [{ x_data: [0, 1], y_data: [0.2, 0.4], marker_name: "1 mm/s" }];
    const view = renderHook((value) => useSameWhileEqual(value), {
      initialProps: first,
    });

    view.rerender(second);

    expect(view.result.current.value).toBe(first);
    expect(view.result.current.revision).toBe(1);
  });

  test(`given a value whose content differs from the last one,
 when it is rendered again,
 then the new one is returned, at the next revision`, () => {
    const first = [{ x_data: [0, 1], y_data: [0.2, 0.4], marker_name: "1 mm/s" }];
    const second = [{ x_data: [0, 1], y_data: [0.2, 0.5], marker_name: "1 mm/s" }];
    const view = renderHook((value) => useSameWhileEqual(value), {
      initialProps: first,
    });

    view.rerender(second);

    expect(view.result.current.value).toBe(second);
    expect(view.result.current.revision).toBe(2);
  });

  test(`given a value that changed once,
 when the changed content comes again as another object,
 then the changed one is returned, at its revision`, () => {
    const first = [{ x_data: [0, 1], y_data: [0.2, 0.4], marker_name: "1 mm/s" }];
    const second = [{ x_data: [0, 1], y_data: [0.2, 0.5], marker_name: "1 mm/s" }];
    const third = [{ x_data: [0, 1], y_data: [0.2, 0.5], marker_name: "1 mm/s" }];
    const view = renderHook((value) => useSameWhileEqual(value), {
      initialProps: first,
    });
    view.rerender(second);

    view.rerender(third);

    expect(view.result.current.value).toBe(second);
    expect(view.result.current.revision).toBe(2);
  });
});
