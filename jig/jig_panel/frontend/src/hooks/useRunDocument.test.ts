// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useRunDocument } from "./useRunDocument";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useRunDocument", () => {
  it("reads a row that holds the whole run as is, without asking the server", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const row = {
      id: "1797696916685",
      key: "1797696916685",
      value: { rev: "3-a" },
      doc: { _id: "1797696916685", name: "Pulse traces", modules: {} },
    };

    const { result } = renderHook(() => useRunDocument(row));

    expect(result.current).toEqual({
      state: "done",
      run: { _id: "1797696916685", name: "Pulse traces", modules: {} },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks for the whole run of a summary row, once it is opened", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: "1797696916685",
            key: "1797696916685",
            value: { rev: "1-0" },
            doc: { _id: "1797696916685", name: "Pulse traces", modules: {} },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const row = {
      id: "1797696916685",
      key: "1797696916685",
      value: { rev: "1-0", summary: true },
      doc: { _id: "1797696916685", name: "Pulse traces" },
    };

    const { result } = renderHook(() => useRunDocument(row));

    expect(result.current).toEqual({ state: "loading" });
    await waitFor(() =>
      expect(result.current).toEqual({
        state: "done",
        run: { _id: "1797696916685", name: "Pulse traces", modules: {} },
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/json_data/1797696916685");
  });

  it("says why the whole run of a summary row cannot be had", async () => {
    const fetchMock = vi.fn(
      async () => new Response("{}", { status: 404, statusText: "Not Found" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const row = {
      id: "1797696916685",
      key: "1797696916685",
      value: { rev: "1-0", summary: true },
      doc: { _id: "1797696916685", name: "Pulse traces" },
    };

    const { result } = renderHook(() => useRunDocument(row));

    await waitFor(() =>
      expect(result.current).toEqual({
        state: "error",
        error: new Error("404 Not Found"),
      }),
    );
  });
});
