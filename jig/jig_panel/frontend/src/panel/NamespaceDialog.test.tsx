// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { fieldSections } from "@/lib/namespaces";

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
    },
  });
});

afterEach(() => {
  cleanup();
});

describe("NamespaceDialog", () => {
  it("asks a new namespace its name, then each value under its section", () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "Host or host:port", options_module: "", options_depend_on: [] },
      { name: "note", label: "Note", section: "", required: false, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={undefined}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(screen.getByRole("heading", { name: "New namespace" })).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(["General", "Connection", "Settings"]);
    expect(
      screen.getAllByRole("textbox").map((input) => (input as HTMLInputElement).value),
    ).toEqual(["", "", ""]);
    expect(screen.getByText("Host or host:port")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("saves what was typed, then closes", async () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={undefined}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.type(screen.getByLabelText("Name"), "Station-D");
    await userEvent.type(screen.getByLabelText("Instrument API Host"), "192.0.2.43");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave.mock.calls).toEqual([
      [{ name: "Station-D", values: { host: "192.0.2.43" } }],
    ]);
    expect(onClose.mock.calls).toEqual([[]]);
  });

  it("opens an existing namespace on its values, with its id", () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const namespace = {
      id: "4baef84a-bd00-4a97-b42e-9e8bf15c8836",
      name: "Station-D",
      values: { host: "192.0.2.43" },
    };
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    expect(screen.getByRole("heading", { name: "Edit namespace" })).toBeTruthy();
    expect(
      screen.getAllByRole("textbox").map((input) => (input as HTMLInputElement).value),
    ).toEqual(["Station-D", "192.0.2.43"]);
    expect(screen.getByText("4baef84a-bd00-4a97-b42e-9e8bf15c8836")).toBeTruthy();
  });

  it("stays open and says why when the save is refused", async () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const onSave = vi.fn().mockRejectedValue(new Error("Instrument API Host is required"));
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={undefined}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.type(screen.getByLabelText("Name"), "Station-D");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert").textContent).toBe("Instrument API Host is required");
    expect(onClose.mock.calls).toEqual([]);
  });

  it("deletes only once the question is answered", async () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const namespace = {
      id: "4baef84a-bd00-4a97-b42e-9e8bf15c8836",
      name: "Station-D",
      values: { host: "192.0.2.43" },
    };
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const askedBeforeDeleting = onDelete.mock.calls.length;
    expect(screen.getByText("Delete this namespace?")).toBeTruthy();
    const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
    await userEvent.click(confirmButtons[confirmButtons.length - 1]);

    expect(askedBeforeDeleting).toBe(0);
    expect(onDelete.mock.calls).toEqual([[]]);
    expect(onClose.mock.calls).toEqual([[]]);
  });

  it("keeps the namespace when the question is cancelled", async () => {
    const fields = [
      { name: "host", label: "Instrument API Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];
    const namespace = {
      id: "4baef84a-bd00-4a97-b42e-9e8bf15c8836",
      name: "Station-D",
      values: { host: "192.0.2.43" },
    };
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <NamespaceDialog
          isOpen={true}
          fields={fields}
          namespace={namespace}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onDelete.mock.calls).toEqual([]);
    expect(screen.queryByText("Delete this namespace?")).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });
});

describe("fieldSections", () => {
  it("groups fields under their section, in order of first appearance", () => {
    const fields = [
      { name: "host", label: "Host", section: "Connection", required: true, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "note", label: "Note", section: "", required: false, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
      { name: "port", label: "Port", section: "Connection", required: false, placeholder: "", hint: "", options_module: "", options_depend_on: [] },
    ];

    const sections = fieldSections(fields);

    expect(
      sections.map((entry) => [entry.section, entry.fields.map((field) => field.name)]),
    ).toEqual([
      ["Connection", ["host", "port"]],
      ["", ["note"]],
    ]);
  });
});
