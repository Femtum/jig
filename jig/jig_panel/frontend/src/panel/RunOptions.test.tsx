// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { toast } from "sonner";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { RunOptions } from "./RunOptions";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    runOption: { changeFailed: "Could not change {{option}}" },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.error).mockClear();
});

interface Answer {
  status: number;
  body: unknown;
}

/** A server that answers each request with the next answer, and keeps the requests. */
function serverAnswering(answers: Answer[]) {
  const requests: [string, string, unknown][] = [];
  const left = [...answers];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      requests.push([
        init?.method ?? "GET",
        url,
        init?.body ? JSON.parse(String(init.body)) : null,
      ]);
      const answer = left.shift();
      return {
        ok: answer?.status === 200,
        status: answer?.status,
        json: async () => answer?.body,
      };
    }),
  );
  return requests;
}

function renderRunOptions(isDisabled: boolean) {
  return render(
    <I18nextProvider i18n={i18n}>
      <RunOptions isDisabled={isDisabled} />
    </I18nextProvider>,
  );
}

describe("RunOptions", () => {
  it("shows each option as a group of buttons, the chosen one pressed", async () => {
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
    ]);

    renderRunOptions(false);

    const group = await screen.findByRole("group", { name: "Results" });
    expect(group).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Datastore" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(screen.getByRole("button", { name: "Datastore" }).getAttribute("title")).toBe(
      "On the station",
    );
    expect(screen.getByRole("button", { name: "Local" }).getAttribute("title")).toBeNull();
    expect(requests).toEqual([["GET", "/api/run-options", null]]);
  });

  it("sends the choice picked and presses the one the server answers with", async () => {
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "local",
            },
          ],
        },
      },
    ]);
    renderRunOptions(false);

    await userEvent.click(await screen.findByRole("button", { name: "Local" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(
      screen.getByRole("button", { name: "Datastore" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(requests).toEqual([
      ["GET", "/api/run-options", null],
      ["PUT", "/api/run-options/results", { value: "local" }],
    ]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("sends nothing when the choice picked is already the chosen one", async () => {
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
    ]);
    renderRunOptions(false);

    await userEvent.click(await screen.findByRole("button", { name: "Datastore" }));

    expect(
      screen.getByRole("button", { name: "Datastore" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(requests).toEqual([["GET", "/api/run-options", null]]);
  });

  it("keeps the choice and says why when the server refuses the change", async () => {
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
      { status: 500, body: { detail: "run_options.json: cannot be read" } },
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
    ]);
    renderRunOptions(false);

    await userEvent.click(await screen.findByRole("button", { name: "Local" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not change Results", {
        description: "run_options.json: cannot be read",
      }),
    );
    await waitFor(() =>
      expect(requests).toEqual([
        ["GET", "/api/run-options", null],
        ["PUT", "/api/run-options/results", { value: "local" }],
        ["GET", "/api/run-options", null],
      ]),
    );
    expect(
      screen.getByRole("button", { name: "Datastore" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("shows what the server stored when a change fails after an earlier one was stored", async () => {
    const datastoreChosen = {
      options: [
        {
          name: "results",
          label: "Results",
          choices: [
            { value: "datastore", label: "Datastore", description: "On the station" },
            { value: "local", label: "Local", description: "" },
            { value: "archive", label: "Archive", description: "" },
          ],
          default: "datastore",
          value: "datastore",
        },
      ],
    };
    const localChosen = {
      options: [
        {
          name: "results",
          label: "Results",
          choices: [
            { value: "datastore", label: "Datastore", description: "On the station" },
            { value: "local", label: "Local", description: "" },
            { value: "archive", label: "Archive", description: "" },
          ],
          default: "datastore",
          value: "local",
        },
      ],
    };
    let answerSlowChange: (body: unknown) => void = () => undefined;
    const answers: { status: number; body: Promise<unknown> }[] = [
      { status: 200, body: Promise.resolve(datastoreChosen) },
      {
        status: 200,
        body: new Promise((resolve) => {
          answerSlowChange = resolve;
        }),
      },
      { status: 500, body: Promise.resolve({ detail: "run_options.json: cannot be written" }) },
      { status: 200, body: Promise.resolve(localChosen) },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const answer = answers.shift();
        return {
          ok: answer?.status === 200,
          status: answer?.status,
          json: async () => answer?.body,
        };
      }),
    );
    renderRunOptions(false);
    await userEvent.click(await screen.findByRole("button", { name: "Local" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));

    answerSlowChange(localChosen);

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(
      screen.getByRole("button", { name: "Archive" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(toast.error).toHaveBeenCalledWith("Could not change Results", {
      description: "run_options.json: cannot be written",
    });
  });

  it("locks the buttons while a run is going", async () => {
    serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
    ]);

    renderRunOptions(true);

    const group = (await screen.findByRole("group", {
      name: "Results",
    })) as HTMLFieldSetElement;
    expect(group.disabled).toBe(true);
  });

  it("reads the choices again when the window comes back to the front", async () => {
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "datastore",
            },
          ],
        },
      },
      {
        status: 200,
        body: {
          options: [
            {
              name: "results",
              label: "Results",
              choices: [
                { value: "datastore", label: "Datastore", description: "On the station" },
                { value: "local", label: "Local", description: "" },
              ],
              default: "datastore",
              value: "local",
            },
          ],
        },
      },
    ]);
    renderRunOptions(false);
    await screen.findByRole("group", { name: "Results" });

    fireEvent.focus(window);

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(requests).toEqual([
      ["GET", "/api/run-options", null],
      ["GET", "/api/run-options", null],
    ]);
  });

  it("ignores the answer to a read that a later change overtook", async () => {
    const datastoreChosen = {
      options: [
        {
          name: "results",
          label: "Results",
          choices: [
            { value: "datastore", label: "Datastore", description: "On the station" },
            { value: "local", label: "Local", description: "" },
          ],
          default: "datastore",
          value: "datastore",
        },
      ],
    };
    const localChosen = {
      options: [
        {
          name: "results",
          label: "Results",
          choices: [
            { value: "datastore", label: "Datastore", description: "On the station" },
            { value: "local", label: "Local", description: "" },
          ],
          default: "datastore",
          value: "local",
        },
      ],
    };
    let answerSlowRead: (body: unknown) => void = () => undefined;
    const answers: Promise<unknown>[] = [
      Promise.resolve(datastoreChosen),
      new Promise((resolve) => {
        answerSlowRead = resolve;
      }),
      Promise.resolve(localChosen),
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const body = answers.shift();
        return { ok: true, status: 200, json: async () => body };
      }),
    );
    renderRunOptions(false);
    await screen.findByRole("group", { name: "Results" });
    fireEvent.focus(window);
    await userEvent.click(screen.getByRole("button", { name: "Local" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
      ).toBe("true"),
    );

    answerSlowRead(datastoreChosen);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(
      screen.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "Datastore" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("shows nothing when the project declares no run option", async () => {
    const requests = serverAnswering([{ status: 200, body: { options: [] } }]);

    const { container } = renderRunOptions(false);

    await waitFor(() => expect(requests).toEqual([["GET", "/api/run-options", null]]));
    expect(container.innerHTML).toBe("");
  });
});
