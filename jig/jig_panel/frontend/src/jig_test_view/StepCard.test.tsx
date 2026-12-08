import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { encodeText } from "@/lib/dialogAnswer";

import { WidgetType } from "./DialogBox";
import { StepCard } from "./StepCard";
import type { DialogBoxProps } from "./TestSuite";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    button: { confirm: "Confirm", pass: "Pass", fail: "Fail" },
    stepPanel: { previous: "Previous", next: "Next" },
    operatorDialog: {
      fieldNotEmpty: "The field must not be empty",
      enterAnswer: "Answer",
      photo: {
        takePhoto: "Take photo",
        chooseFile: "Choose file",
        count: "{{count}} of {{max}} photos",
        stillUploading: "A photo is still uploading",
        scanHint: "Or scan with a phone",
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const dialog = (overrides: Partial<DialogBoxProps> = {}): DialogBoxProps => ({
  dialog_text: "Unpack the laser box.\nRemove the rubber feet.",
  visible: true,
  id: "dialog-1",
  pass_fail: false,
  ...overrides,
});

const answered = () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: true,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return () =>
    fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
};

const renderCard = (dialogBox: DialogBoxProps) =>
  render(
    <I18nextProvider i18n={i18n}>
      <StepCard
        dialogBox={dialogBox}
        caseName="5. Inspect the laser box (FB)"
      />
    </I18nextProvider>,
  );

describe("StepCard", () => {
  it("shows the step's title and every line of its instruction", () => {
    renderCard(dialog());

    expect(screen.getByRole("heading")).toHaveTextContent(
      "Inspect the laser box",
    );
    expect(screen.getByText("Remove the rubber feet.")).toBeInTheDocument();
  });

  it("leaves out the instruction of a step whose title says it all", () => {
    const { container } = renderCard(
      dialog({ dialog_text: "", title_bar: "Close the lid" }),
    );

    expect(screen.getByRole("heading")).toHaveTextContent("Close the lid");
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });

  it("answers a pass/fail step with the test's own labels", async () => {
    const answers = answered();
    renderCard(dialog({ pass_fail: true, button_text: ["Done", "Not done"] }));

    await userEvent.click(screen.getByRole("button", { name: "Not done" }));

    expect(answers()).toEqual([{ result: "failed", data: "ok" }]);
  });

  it("refuses an empty text answer, then sends the typed one encoded", async () => {
    const answers = answered();
    renderCard(dialog({ widget: { type: WidgetType.TextInput, info: {} } }));

    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(screen.getByRole("alert")).toHaveTextContent("must not be empty");

    await userEvent.type(screen.getByPlaceholderText("Answer"), "LH 42{Enter}");

    expect(answers()).toEqual([
      { result: "confirm", data: encodeText("LH 42") },
    ]);
  });

  it("answers a choice with the option picked", async () => {
    const answers = answered();
    renderCard(
      dialog({
        widget: {
          type: WidgetType.RadioButton,
          info: { fields: ["Crate A", "Crate B"] },
        },
      }),
    );

    await userEvent.click(screen.getByLabelText("Crate B"));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(answers()).toEqual([
      { result: "confirm", data: encodeText("Crate B") },
    ]);
  });

  it("draws the HTML a multistep page carries", () => {
    const dialogBox: DialogBoxProps = {
      dialog_text: "Wire the bench.",
      visible: true,
      id: "dialog-1",
      pass_fail: false,
      widget: {
        type: WidgetType.Multistep,
        info: {
          steps: [
            {
              info: {
                title: "Connector J3",
                html: { code_or_url: "<p>Plug J3</p>", is_raw_html: true },
              },
            },
          ],
        },
      },
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepCard dialogBox={dialogBox} caseName="2. Wiring" />
      </I18nextProvider>,
    );

    expect(screen.getByTitle("Connector J3")).toHaveAttribute(
      "srcdoc",
      "<p>Plug J3</p>",
    );
  });

  it("loads the address a multistep page links to", () => {
    const dialogBox: DialogBoxProps = {
      dialog_text: "Wire the bench.",
      visible: true,
      id: "dialog-1",
      pass_fail: false,
      widget: {
        type: WidgetType.Multistep,
        info: {
          steps: [
            {
              info: {
                title: "Connector J3",
                html: {
                  code_or_url: "http://bench.local/j3.html",
                  is_raw_html: false,
                },
              },
            },
          ],
        },
      },
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepCard dialogBox={dialogBox} caseName="2. Wiring" />
      </I18nextProvider>,
    );

    expect(screen.getByTitle("Connector J3")).toHaveAttribute(
      "src",
      "http://bench.local/j3.html",
    );
  });

  it("puts each line of a multistep page's text in its own paragraph", () => {
    const dialogBox: DialogBoxProps = {
      dialog_text: "Wire the bench.",
      visible: true,
      id: "dialog-1",
      pass_fail: false,
      widget: {
        type: WidgetType.Multistep,
        info: {
          steps: [
            {
              info: {
                title: "Connector J3",
                text: "Plug J3.\nTighten both screws.",
              },
            },
          ],
        },
      },
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepCard dialogBox={dialogBox} caseName="2. Wiring" />
      </I18nextProvider>,
    );

    expect(
      screen.getAllByText(/Plug J3\.|Tighten both screws\./).map((line) => ({
        tag: line.tagName,
        text: line.textContent,
      })),
    ).toEqual([
      { tag: "P", text: "Plug J3." },
      { tag: "P", text: "Tighten both screws." },
    ]);
  });

  it("opens the HTML of the next multistep page in a frame of its own", async () => {
    const dialogBox: DialogBoxProps = {
      dialog_text: "Wire the bench.",
      visible: true,
      id: "dialog-1",
      pass_fail: false,
      widget: {
        type: WidgetType.Multistep,
        info: {
          steps: [
            {
              info: {
                title: "Connector J3",
                html: { code_or_url: "<p>Plug J3</p>", is_raw_html: true },
              },
            },
            {
              info: {
                title: "Connector J4",
                html: {
                  code_or_url: "http://bench.local/j4.html",
                  is_raw_html: false,
                },
              },
            },
          ],
        },
      },
    };
    render(
      <I18nextProvider i18n={i18n}>
        <StepCard dialogBox={dialogBox} caseName="2. Wiring" />
      </I18nextProvider>,
    );
    const firstFrame = screen.getByTitle("Connector J3");

    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    const nextFrame = screen.getByTitle("Connector J4");
    expect(nextFrame).not.toBe(firstFrame);
    expect(nextFrame).toHaveAttribute("src", "http://bench.local/j4.html");
    expect(nextFrame).not.toHaveAttribute("srcdoc");
  });

  it("answers the ticks and the photos of a step together, in one card", async () => {
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:rail" });
    const posted: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/confirm_dialog_box") {
          posted.push(JSON.parse(String(init?.body)));
        }
        return {
          ok: true,
          json: async () =>
            url === "/api/upload_photo" ? { id: "p-rail" } : { url: null },
        };
      }),
    );
    renderCard(
      dialog({
        pass_fail: true,
        button_text: ["Done", "Not done"],
        widget: {
          type: WidgetType.Form,
          info: {
            fields: [
              { type: "boolean", name: "nut_31u", label: "31U: 22 in shelf" },
              {
                type: "photo",
                name: "photos",
                label: "Each front rail",
                min_photos: 0,
                max_photos: 2,
              },
            ],
          },
        },
      }),
    );

    await userEvent.click(screen.getByLabelText("31U: 22 in shelf"));
    const [, chooser] =
      document.querySelectorAll<HTMLInputElement>("input[type=file]");
    fireEvent.change(chooser, {
      target: {
        files: [new File(["jpeg"], "rail.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() =>
      expect(screen.getByText("1 of 2 photos")).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(posted).toEqual([
      { result: "passed", data: { nut_31u: true, photos: ["p-rail"] } },
    ]);
  });

  it("takes the phone's photos while the operator ticks the rest of the form", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () =>
          url.endsWith("/photos")
            ? { photos: [{ id: "p-rail" }] }
            : { url: "http://192.168.137.1:8000/capture/rail-token" },
      })),
    );
    renderCard(
      dialog({
        widget: {
          type: WidgetType.Form,
          info: {
            fields: [
              { type: "boolean", name: "nut_31u", label: "31U: 22 in shelf" },
              {
                type: "photo",
                name: "photos",
                label: "Each front rail",
                min_photos: 0,
                max_photos: 2,
                capture_token: "rail-token",
              },
            ],
          },
        },
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    fireEvent.click(screen.getByLabelText("31U: 22 in shelf"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(screen.getByText("1 of 2 photos")).toBeInTheDocument();
  });

  it("waits for a photo still uploading before answering the form", async () => {
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:rail" });
    const posted: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/confirm_dialog_box") {
          posted.push(JSON.parse(String(init?.body)));
        }
        if (url === "/api/upload_photo") {
          return new Promise(() => undefined);
        }
        return { ok: true, json: async () => ({ url: null }) };
      }),
    );
    renderCard(
      dialog({
        pass_fail: true,
        button_text: ["Done", "Not done"],
        widget: {
          type: WidgetType.Form,
          info: {
            fields: [
              {
                type: "photo",
                name: "photos",
                label: "Rail",
                min_photos: 0,
                max_photos: 2,
              },
            ],
          },
        },
      }),
    );

    const [, chooser] =
      document.querySelectorAll<HTMLInputElement>("input[type=file]");
    fireEvent.change(chooser, {
      target: {
        files: [new File(["jpeg"], "rail.jpg", { type: "image/jpeg" })],
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(posted).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A photo is still uploading",
    );
  });
});
