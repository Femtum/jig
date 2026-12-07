// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { NamespaceDialog } from "./NamespaceDialog";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    namespace: {
      new: "New namespace",
      edit: "Edit namespace",
      description: "A namespace holds the settings runs are started with.",
      general: "General",
      name: "Name",
      settings: "Settings",
      save: "Save",
      delete: "Delete",
      deleteQuestion: "Delete this namespace?",
      cancel: "Cancel",
      loadingChoices: "Loading the choices…",
      retry: "Retry",
      choicesNeed: "Fill in {{fields}} first",
      choose: "Choose…",
      noChoice: "None",
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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

const optionsOf = (select: HTMLElement) =>
  Array.from((select as HTMLSelectElement).options).map((option) => [
    option.value,
    option.textContent,
  ]);

describe("NamespaceChoiceField", () => {
  it("lists the choices the project gives for the values of the namespace", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    const requests = serverAnswering([
      {
        status: 200,
        body: {
          options: [
            { value: "0f3c", label: "Station-D" },
            { value: "77aa", label: "Station-E" },
          ],
        },
      },
    ]);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );

    const select = screen.getByRole("combobox", { name: "Tenant" });
    await waitFor(() =>
      expect(optionsOf(select)).toEqual([
        ["", "Default tenant"],
        ["0f3c", "Station-D"],
        ["77aa", "Station-E"],
      ]),
    );
    expect((select as HTMLSelectElement).value).toBe("0f3c");
    expect(requests).toEqual([
      [
        "POST",
        "/api/namespaces/fields/tenant/options",
        { values: { host: "192.0.2.43", tenant: "0f3c" } },
      ],
    ]);
  });

  it("saves the value of the choice picked", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "" } };
    serverAnswering([
      {
        status: 200,
        body: {
          options: [
            { value: "0f3c", label: "Station-D" },
            { value: "77aa", label: "Station-E" },
          ],
        },
      },
    ]);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    await screen.findByRole("option", { name: "Station-E" });

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Tenant" }), "77aa");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave.mock.calls).toEqual([
      [{ name: "Station-D", values: { host: "192.0.2.43", tenant: "77aa" } }],
    ]);
  });

  it("waits for the values the choices depend on, and asks nothing meanwhile", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = undefined;
    const requests = serverAnswering([]);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );

    const select = screen.getByRole("combobox", { name: "Tenant" }) as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(optionsOf(select)).toEqual([["", "Default tenant"]]);
    expect(screen.getByText("Fill in Datastore API Host first")).toBeTruthy();
    expect(requests).toEqual([]);
  });

  it("asks again a moment after a value the choices depend on changes", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    const requests = serverAnswering([
      { status: 200, body: { options: [{ value: "0f3c", label: "Station-D" }] } },
      { status: 200, body: { options: [{ value: "77aa", label: "Station-E" }] } },
    ]);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    await screen.findByRole("option", { name: "Station-D" });

    await userEvent.type(screen.getByRole("textbox", { name: "Datastore API Host" }), "4");

    const select = screen.getByRole("combobox", { name: "Tenant" });
    await waitFor(
      () =>
        expect(optionsOf(select)).toEqual([
          ["", "Default tenant"],
          ["77aa", "Station-E"],
        ]),
      { timeout: 3000 },
    );
    expect((select as HTMLSelectElement).value).toBe("");
    expect(requests).toEqual([
      [
        "POST",
        "/api/namespaces/fields/tenant/options",
        { values: { host: "192.0.2.43", tenant: "0f3c" } },
      ],
      [
        "POST",
        "/api/namespaces/fields/tenant/options",
        { values: { host: "192.0.2.434", tenant: "0f3c" } },
      ],
    ]);
  });

  it("does not save a choice made for other values while the new list is awaited", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    serverAnswering([
      { status: 200, body: { options: [{ value: "0f3c", label: "Station-D" }] } },
      { status: 200, body: { options: [{ value: "77aa", label: "Station-E" }] } },
    ]);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    await screen.findByRole("option", { name: "Station-D" });

    await userEvent.type(
      screen.getByRole("textbox", { name: "Datastore API Host" }),
      "4{Enter}",
    );

    expect(onSave).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("saves without a choice the new list does not hold, once it has answered", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    serverAnswering([
      { status: 200, body: { options: [{ value: "0f3c", label: "Station-D" }] } },
      { status: 200, body: { options: [{ value: "77aa", label: "Station-E" }] } },
    ]);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    await screen.findByRole("option", { name: "Station-D" });
    await userEvent.type(screen.getByRole("textbox", { name: "Datastore API Host" }), "4");
    await screen.findByRole("option", { name: "Station-E" }, { timeout: 3000 });

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({
      name: "Station-D",
      values: { host: "192.0.2.434", tenant: "" },
    });
  });

  it("keeps a stored value the project cannot list, says why, and asks again on demand", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    const requests = serverAnswering([
      { status: 502, body: { detail: "The datastore at 192.0.2.43:5208 does not answer" } },
      { status: 200, body: { options: [{ value: "0f3c", label: "Station-D" }] } },
    ]);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    const select = screen.getByRole("combobox", { name: "Tenant" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The datastore at 192.0.2.43:5208 does not answer",
    );
    expect(optionsOf(select)).toEqual([
      ["", "Default tenant"],
      ["0f3c", "0f3c"],
    ]);
    expect((select as HTMLSelectElement).value).toBe("0f3c");

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(optionsOf(select)).toEqual([
        ["", "Default tenant"],
        ["0f3c", "Station-D"],
      ]),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(requests.length).toBe(2);
  });

  it("keeps a stored value the list does not hold when the list comes after a retry", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } };
    serverAnswering([
      { status: 502, body: { detail: "The datastore at 192.0.2.43:5208 does not answer" } },
      { status: 200, body: { options: [{ value: "77aa", label: "Station-E" }] } },
    ]);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
    await screen.findByRole("alert");

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    const select = screen.getByRole("combobox", { name: "Tenant" });
    await waitFor(() =>
      expect(optionsOf(select)).toEqual([
        ["", "Default tenant"],
        ["0f3c", "0f3c"],
        ["77aa", "Station-E"],
      ]),
    );
    expect((select as HTMLSelectElement).value).toBe("0f3c");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls).toEqual([
      [{ name: "Station-D", values: { host: "192.0.2.43", tenant: "0f3c" } }],
    ]);
  });

  it("waits for the typing to pause before asking, from the first character on", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "tenant", label: "Tenant", section: "Connection", required: false, placeholder: "Default tenant", hint: "", options_module: "my_project.tenants", options_depend_on: ["host"] },
    ];
    const namespace = undefined;
    const requests = serverAnswering([
      { status: 200, body: { options: [{ value: "0f3c", label: "Station-D" }] } },
    ]);
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );

    await userEvent.type(
      screen.getByRole("textbox", { name: "Datastore API Host" }),
      "192.0.2.43",
    );

    await screen.findByRole("option", { name: "Station-D" }, { timeout: 3000 });
    expect(requests).toEqual([
      [
        "POST",
        "/api/namespaces/fields/tenant/options",
        { values: { host: "192.0.2.43", tenant: "" } },
      ],
    ]);
  });

  it("keeps a value typed when the server does not say whether it is a choice", async () => {
    const fields = [
      { name: "host", label: "Datastore API Host", section: "Connection", required: true, placeholder: "", hint: "" },
    ] as unknown as Parameters<typeof NamespaceDialog>[0]["fields"];
    const namespace = { id: "a", name: "Station-D", values: { host: "192.0.2.43" } };
    const requests = serverAnswering([]);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );

    expect(
      (screen.getByRole("textbox", { name: "Datastore API Host" }) as HTMLInputElement).value,
    ).toBe("192.0.2.43");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(requests).toEqual([]);
  });

  it("asks a required choice to be made rather than offering none", async () => {
    const fields = [
      { name: "port", label: "Port", section: "Connection", required: true, placeholder: "", hint: "", options_module: "my_project.ports", options_depend_on: [] },
    ];
    const namespace = undefined;
    serverAnswering([
      { status: 200, body: { options: [{ value: "com3", label: "COM3" }] } },
    ]);

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );

    const select = screen.getByRole("combobox", { name: "Port" });
    await waitFor(() =>
      expect(optionsOf(select)).toEqual([
        ["", "Choose…"],
        ["com3", "COM3"],
      ]),
    );
    expect((select as HTMLSelectElement).options[0].disabled).toBe(true);
  });
});
