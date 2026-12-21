import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useStorageData } from "./useStorageData";

vi.mock("use-pouchdb", () => ({
  useAllDocs: () => ({ rows: [], state: "done", loading: false, error: null }),
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useStorageData with JSON storage", () => {
  it("asks for the finished runs again as soon as the live run stops", async () => {
    const liveAnswers = [
      { _id: "live", start_time: 100 },
      { _id: "live", start_time: 100, stop_time: 160 },
    ];
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") return { rows: [] };
        const doc = liveAnswers.shift();
        return { rows: [{ id: "live", key: "live", value: { rev: "1" }, doc }] };
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/storage_type",
      "/api/json_data?scope=all",
      "/api/json_data?scope=live",
      "/api/json_data?scope=live",
      "/api/json_data?scope=all",
    ]);
  });

  it("waits for the next interval while the same run goes on", async () => {
    const liveAnswers = [
      { _id: "live", start_time: 100 },
      { _id: "live", start_time: 100 },
    ];
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") return { rows: [] };
        const doc = liveAnswers.shift();
        return { rows: [{ id: "live", key: "live", value: { rev: "1" }, doc }] };
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/storage_type",
      "/api/json_data?scope=all",
      "/api/json_data?scope=live",
      "/api/json_data?scope=live",
    ]);
  });

  it("keeps the run just stored when an older poll of the finished runs answers last", async () => {
    let answerFirstHistoryPoll: (answer: object) => void = () => undefined;
    const historyAnswers = [
      new Promise<object>((resolve) => {
        answerFirstHistoryPoll = resolve;
      }),
      Promise.resolve({
        rows: [
          {
            id: "1700",
            key: "1700",
            value: { rev: "1" },
            doc: { _id: "1700", start_time: 100, stop_time: 160 },
          },
        ],
      }),
    ];
    const liveAnswers = [
      { _id: "live", start_time: 100 },
      { _id: "live", start_time: 100, stop_time: 160 },
    ];
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") return historyAnswers.shift();
        const doc = liveAnswers.shift();
        return { rows: [{ id: "live", key: "live", value: { rev: "1" }, doc }] };
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    await act(async () => {
      answerFirstHistoryPoll({ rows: [] });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.rows).toEqual([
      {
        id: "1700",
        key: "1700",
        value: { rev: "1" },
        doc: { _id: "1700", start_time: 100, stop_time: 160 },
      },
      {
        id: "live",
        key: "live",
        value: { rev: "1" },
        doc: { _id: "live", start_time: 100, stop_time: 160 },
      },
    ]);
  });

  it("does not ask for the finished runs again when an older live poll answers last", async () => {
    let answerSecondLivePoll: (answer: object) => void = () => undefined;
    const liveAnswers = [
      Promise.resolve({
        rows: [
          {
            id: "live",
            key: "live",
            value: { rev: "1" },
            doc: { _id: "live", start_time: 100 },
          },
        ],
      }),
      new Promise<object>((resolve) => {
        answerSecondLivePoll = resolve;
      }),
      Promise.resolve({
        rows: [
          {
            id: "live",
            key: "live",
            value: { rev: "2" },
            doc: { _id: "live", start_time: 100, stop_time: 160 },
          },
        ],
      }),
      Promise.resolve({
        rows: [
          {
            id: "live",
            key: "live",
            value: { rev: "2" },
            doc: { _id: "live", start_time: 100, stop_time: 160 },
          },
        ],
      }),
    ];
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") return { rows: [] };
        return liveAnswers.shift();
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    await act(async () => {
      answerSecondLivePoll({
        rows: [
          {
            id: "live",
            key: "live",
            value: { rev: "1" },
            doc: { _id: "live", start_time: 100 },
          },
        ],
      });
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/storage_type",
      "/api/json_data?scope=all",
      "/api/json_data?scope=live",
      "/api/json_data?scope=live",
      "/api/json_data?scope=live",
      "/api/json_data?scope=all",
      "/api/json_data?scope=live",
    ]);
  });

  it("keeps the live run on screen when a later poll of the finished runs fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const historyAnswers = [{ rows: [] }];
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") {
          const answer = historyAnswers.shift();
          if (!answer) throw new Error("timeout");
          return answer;
        }
        return {
          rows: [
            { id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } },
          ],
        };
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });

    expect(result.current).toEqual({
      rows: [
        { id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } },
      ],
      state: "done",
      loading: false,
      error: null,
    });
  });

  it("reports the storage as failed when the live poll fails", async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      status: 200,
      headers: new Headers(),
      json: async () => {
        if (url === "/api/storage_type") return { storage_type: "json" };
        if (url === "/api/json_data?scope=all") return { rows: [] };
        throw new Error("timeout");
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(result.current).toEqual({
      rows: [],
      state: "error",
      loading: false,
      error: new Error("timeout"),
    });
  });
  it("sends back the tags of the rows it holds, and keeps them on screen when unchanged", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const heldTag = (init?.headers as Record<string, string> | undefined)?.[
        "If-None-Match"
      ];
      if (url === "/api/storage_type") {
        return new Response(JSON.stringify({ storage_type: "json" }));
      }
      if (url === "/api/json_data?scope=all" && heldTag === '"all-1"') {
        return new Response(null, { status: 304 });
      }
      if (url === "/api/json_data?scope=all") {
        return new Response(JSON.stringify({ rows: [], total_rows: 0 }), {
          headers: { ETag: '"all-1"' },
        });
      }
      if (heldTag === '"live-1"') {
        return new Response(null, { status: 304 });
      }
      return new Response(
        JSON.stringify({
          rows: [{ id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } }],
          total_rows: 1,
        }),
        { headers: { ETag: '"live-1"' } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useStorageData());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });

    const heldTags = fetchMock.mock.calls
      .slice(1)
      .map(([url, init]) => [
        url,
        (init?.headers as Record<string, string>)["If-None-Match"] ?? null,
      ]);
    expect(heldTags.slice(0, 3)).toEqual([
      ["/api/json_data?scope=all", null],
      ["/api/json_data?scope=live", null],
      ["/api/json_data?scope=live", '"live-1"'],
    ]);
    expect(heldTags.at(-1)).toEqual(["/api/json_data?scope=all", '"all-1"']);
    expect(result.current).toEqual({
      rows: [{ id: "live", key: "live", value: { rev: "1" }, doc: { _id: "live" } }],
      state: "done",
      loading: false,
      error: null,
    });
  });
});
