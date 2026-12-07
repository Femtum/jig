// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { NamespaceSwitcher } from "./NamespaceSwitcher";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    namespace: {
      new: "New namespace",
      edit: "Edit namespace",
      switch: "Switch namespace",
      description: "A namespace holds the settings runs are started with.",
      general: "General",
      name: "Name",
      settings: "Settings",
      save: "Save",
      delete: "Delete",
      deleteQuestion: "Delete this namespace?",
      cancel: "Cancel",
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HOST_FIELD = {
  name: "host",
  label: "Instrument API Host",
  section: "Connection",
  required: true,
  placeholder: "",
  hint: "",
  options_module: "",
  options_depend_on: [],
};

/** A server that answers each request with the next state, and keeps the requests. */
function serverAnswering(states: unknown[]) {
  const requests: [string, string, unknown][] = [];
  const answers = [...states];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      requests.push([
        init?.method ?? "GET",
        url,
        init?.body ? JSON.parse(String(init.body)) : null,
      ]);
      return { ok: true, status: 200, json: async () => answers.shift() };
    }),
  );
  return requests;
}

describe("NamespaceSwitcher", () => {
  it("shows nothing when the project has no namespaces", async () => {
    const states = [{ enabled: false, fields: [], namespaces: [], current_id: null }];
    const requests = serverAnswering(states);

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={false} />
      </I18nextProvider>,
    );
    await vi.waitFor(() => expect(requests.length).toBe(1));

    expect(container.textContent).toBe("");
  });

  it("names the current namespace", async () => {
    const states = [
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [
          { id: "a", name: "Station-D", values: { host: "192.0.2.43" } },
          { id: "b", name: "Station-E", values: { host: "192.0.2.44" } },
        ],
        current_id: "b",
      },
    ];
    serverAnswering(states);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={false} />
      </I18nextProvider>,
    );

    expect(await screen.findByText("Station-E")).toBeTruthy();
    expect(screen.queryByText("Station-D")).toBeNull();
  });

  it("picks another namespace from the menu", async () => {
    const states = [
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [
          { id: "a", name: "Station-D", values: { host: "192.0.2.43" } },
          { id: "b", name: "Station-E", values: { host: "192.0.2.44" } },
        ],
        current_id: "b",
      },
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [
          { id: "a", name: "Station-D", values: { host: "192.0.2.43" } },
          { id: "b", name: "Station-E", values: { host: "192.0.2.44" } },
        ],
        current_id: "a",
      },
    ];
    const requests = serverAnswering(states);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={false} />
      </I18nextProvider>,
    );
    await screen.findByText("Station-E");

    await userEvent.click(screen.getByRole("button", { name: "Switch namespace" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Station-D" }));

    expect(await screen.findByText("Station-D")).toBeTruthy();
    expect(requests).toEqual([
      ["GET", "/api/namespaces", null],
      ["POST", "/api/namespaces/a/select", null],
    ]);
  });

  it("offers to create the first namespace, and makes it current", async () => {
    const states = [
      { enabled: true, fields: [HOST_FIELD], namespaces: [], current_id: null },
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [{ id: "a", name: "Station-D", values: { host: "192.0.2.43" } }],
        current_id: "a",
      },
    ];
    const requests = serverAnswering(states);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={false} />
      </I18nextProvider>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "New namespace" }));
    await userEvent.type(screen.getByLabelText("Name"), "Station-D");
    await userEvent.type(screen.getByLabelText("Instrument API Host"), "192.0.2.43");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Station-D")).toBeTruthy();
    expect(requests).toEqual([
      ["GET", "/api/namespaces", null],
      ["POST", "/api/namespaces", { name: "Station-D", values: { host: "192.0.2.43" } }],
    ]);
  });

  it("edits the current namespace from the gear", async () => {
    const states = [
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [{ id: "a", name: "Station-D", values: { host: "192.0.2.43" } }],
        current_id: "a",
      },
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [{ id: "a", name: "Station-D", values: { host: "192.0.2.99" } }],
        current_id: "a",
      },
    ];
    const requests = serverAnswering(states);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={false} />
      </I18nextProvider>,
    );
    await screen.findByText("Station-D");

    await userEvent.click(screen.getByRole("button", { name: "Edit namespace" }));
    await userEvent.clear(screen.getByLabelText("Instrument API Host"));
    await userEvent.type(screen.getByLabelText("Instrument API Host"), "192.0.2.99");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(requests.length).toBe(2));
    expect(requests).toEqual([
      ["GET", "/api/namespaces", null],
      ["PUT", "/api/namespaces/a", { name: "Station-D", values: { host: "192.0.2.99" } }],
    ]);
  });

  it("locks the menu and the gear while a run is going", async () => {
    const states = [
      {
        enabled: true,
        fields: [HOST_FIELD],
        namespaces: [{ id: "a", name: "Station-D", values: { host: "192.0.2.43" } }],
        current_id: "a",
      },
    ];
    serverAnswering(states);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceSwitcher isDisabled={true} />
      </I18nextProvider>,
    );
    await screen.findByText("Station-D");

    expect(
      screen.getByRole("button", { name: "Switch namespace" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "Edit namespace" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
