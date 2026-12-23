import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { ShownStep } from "@/lib/shownStep";

import { WidgetType } from "./DialogBox";
import { STEP_PANEL_OPEN_CLASS, StepPanel } from "./StepPanel";
import type { TestRunI } from "./SuiteList";

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    button: { confirm: "Confirm" },
    stepPanel: {
      label: "Current step",
      progress: "{{done}} of {{total}} steps done",
      stop: "Stop the run",
      waiting: "Step waiting",
      resize: "Resize the panel",
      hide: "Hide the panel",
      showSteps: "Show the {{count}} steps",
      hideSteps: "Hide the steps",
      working: "In progress",
      nothingToDo: "Nothing to do for now.",
    },
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const dialogBox = {
  title_bar: "Inspect the laser box (FB)",
  dialog_text: "Unpack it.",
  visible: true,
  id: "dialog-1",
  pass_fail: false,
};

const run = {
  status: "run",
  modules: {
    "installation/test_reception": {
      name: "Reception",
      cases: {
        test_crates: { name: "1. Crates", status: "passed", msg: ["Done on 2026-12-01 by Sammy"] },
        test_box: { name: "2. Laser box", status: "run", msg: null, dialog_box: dialogBox },
      },
    },
  },
} as unknown as TestRunI;

const step: ShownStep = {
  state: "waiting",
  moduleId: "installation/test_reception",
  caseId: "test_box",
  caseName: "2. Laser box",
  dialogBox,
};

const renderPanel = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <StepPanel run={run} step={step} />
    </I18nextProvider>,
  );

describe("StepPanel", () => {
  it("shows the section's progress and the step waiting", () => {
    renderPanel();

    expect(screen.getByRole("complementary")).toHaveTextContent("1 of 2 steps done");
    expect(screen.getByRole("heading")).toHaveTextContent("Inspect the laser box");
    expect(document.body).toHaveClass(STEP_PANEL_OPEN_CLASS);
  });

  it("unfolds the section's steps on demand, the waiting one marked", async () => {
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Show the 2 steps" }));

    const current = screen.getByText("2. Laser box").closest("li");
    expect(current).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("Done on 2026-12-01 by Sammy")).toBeInTheDocument();
  });

  it("hides behind a button that brings the step back", async () => {
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Hide the panel" }));

    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.body).not.toHaveClass(STEP_PANEL_OPEN_CLASS);

    await userEvent.click(
      screen.getByRole("button", { name: /Step waiting: Inspect the laser box/ }),
    );

    expect(screen.getByRole("complementary")).toBeInTheDocument();
  });

  it("keeps what the operator typed while the panel was hidden", async () => {
    const run = {
      status: "run",
      modules: {
        "installation/test_reception": {
          name: "Reception",
          cases: {
            test_serial: { name: "1. Serial number", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "waiting",
      moduleId: "installation/test_reception",
      caseId: "test_serial",
      caseName: "1. Serial number",
      dialogBox: {
        title_bar: "Serial number",
        dialog_text: "Read the label.",
        visible: true,
        id: "dialog-2",
        pass_fail: false,
        widget: { type: WidgetType.TextInput, info: {} },
      },
    };
    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );
    await userEvent.type(screen.getByRole("textbox"), "LH 42");

    await userEvent.click(screen.getByRole("button", { name: "Hide the panel" }));
    await userEvent.click(
      screen.getByRole("button", { name: /Step waiting: Serial number/ }),
    );

    expect(screen.getByRole("textbox")).toHaveValue("LH 42");
  });

  it("widens with the arrow keys and remembers the width", async () => {
    renderPanel();
    const handle = screen.getByRole("separator", { name: "Resize the panel" });
    const before = Number(handle.getAttribute("aria-valuenow"));

    handle.focus();
    await userEvent.keyboard("{ArrowLeft}");

    const after = Number(handle.getAttribute("aria-valuenow"));
    expect(after).toBeGreaterThan(before);
    expect(localStorage.getItem("jig.stepPanelWidth")).toBe(String(after));
  });

  it("tells the case at work between two steps, with nothing to answer", () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_sample: { name: "1. Prepare the sample", status: "passed", msg: null },
            test_draw: { name: "2. Draw the circles", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_draw",
        name: "2. Draw the circles",
        progress: null,
      },
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "2. Draw the circlesNothing to do for now.",
    );
    expect(screen.getByRole("complementary")).toHaveTextContent("1 of 2 steps done");
    expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();
  });

  it("draws how far the case at work is, apart from what is read aloud", () => {
    const run = {
      status: "run",
      modules: {
        "camera/test_camera_vibration": {
          name: "Camera vibration",
          cases: {
            test_vibration: { name: "1. Sample at rest", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "working",
      moduleId: "camera/test_camera_vibration",
      runningCase: {
        caseId: "test_vibration",
        name: "1. Sample at rest",
        progress: { label: "Frames acquired", done: 213, total: 400 },
      },
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("complementary")).toHaveTextContent("213 / 400");
    expect(
      screen.getByRole("progressbar", { name: "Frames acquired" }),
    ).toHaveAttribute("aria-valuenow", "213");
    expect(screen.getByRole("status")).not.toHaveTextContent("213 / 400");
  });

  it("tells the test is in progress while it moves from one case to the next", () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_sample: { name: "1. Prepare the sample", status: "passed", msg: null },
            test_draw: { name: "2. Draw the circles", status: "ready", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: null,
    };

    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "In progressNothing to do for now.",
    );
  });

  it("marks the case at work among the section's steps", async () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_sample: { name: "1. Prepare the sample", status: "passed", msg: null },
            test_draw: { name: "2. Draw the circles", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_draw",
        name: "2. Draw the circles",
        progress: null,
      },
    };
    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Show the 2 steps" }));

    const current = screen.getByRole("listitem", { current: "step" });
    expect(current).toHaveTextContent("2. Draw the circles");
  });

  it("names the case at work on the button it hides behind", async () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_draw: { name: "2. Draw the circles", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const step: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_draw",
        name: "2. Draw the circles",
        progress: null,
      },
    };
    render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={step} />
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Hide the panel" }));

    expect(
      screen.getByRole("button", { name: "In progress: 2. Draw the circles" }),
    ).toBeInTheDocument();
  });

  it("comes back by itself when a new step waits while it was hidden", async () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_draw: { name: "1. Draw the circles", status: "passed", msg: null },
            test_check: { name: "2. Check the line", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const working: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_check",
        name: "2. Check the line",
        progress: null,
      },
    };
    const waiting: ShownStep = {
      state: "waiting",
      moduleId: "galvo/test_circle",
      caseId: "test_check",
      caseName: "2. Check the line",
      dialogBox: {
        title_bar: "Check the line",
        dialog_text: "Is the line visible?",
        visible: true,
        id: "dialog-3",
        pass_fail: false,
      },
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={working} />
      </I18nextProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hide the panel" }));

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={waiting} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("complementary")).toHaveTextContent("Is the line visible?");
    expect(document.body).toHaveClass(STEP_PANEL_OPEN_CLASS);
  });

  it("stays hidden while the test goes on to another case", async () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_draw: { name: "1. Draw the circles", status: "passed", msg: null },
            test_read: { name: "2. Read the line", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const drawing: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_draw",
        name: "1. Draw the circles",
        progress: null,
      },
    };
    const reading: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_read",
        name: "2. Read the line",
        progress: null,
      },
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={drawing} />
      </I18nextProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hide the panel" }));

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={reading} />
      </I18nextProvider>,
    );

    expect(screen.queryByRole("complementary")).toBeNull();
    expect(
      screen.getByRole("button", { name: "In progress: 2. Read the line" }),
    ).toBeInTheDocument();
  });

  it("starts the next step empty, whatever was typed in the last one", async () => {
    const run = {
      status: "run",
      modules: {
        "installation/test_reception": {
          name: "Reception",
          cases: {
            test_serial: { name: "1. Serial number", status: "passed", msg: null },
            test_batch: { name: "2. Batch number", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const serial: ShownStep = {
      state: "waiting",
      moduleId: "installation/test_reception",
      caseId: "test_serial",
      caseName: "1. Serial number",
      dialogBox: {
        title_bar: "Serial number",
        dialog_text: "Read the label.",
        visible: true,
        id: "dialog-4",
        pass_fail: false,
        widget: { type: WidgetType.TextInput, info: {} },
      },
    };
    const batch: ShownStep = {
      state: "waiting",
      moduleId: "installation/test_reception",
      caseId: "test_batch",
      caseName: "2. Batch number",
      dialogBox: {
        title_bar: "Batch number",
        dialog_text: "Read the box.",
        visible: true,
        id: "dialog-5",
        pass_fail: false,
        widget: { type: WidgetType.TextInput, info: {} },
      },
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={serial} />
      </I18nextProvider>,
    );
    await userEvent.type(screen.getByRole("textbox"), "LH 42");

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={batch} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("heading")).toHaveTextContent("Batch number");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("keeps the section's steps unfolded from one step to the next", async () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_sample: { name: "1. Prepare the sample", status: "passed", msg: null },
            test_draw: { name: "2. Draw the circles", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const waiting: ShownStep = {
      state: "waiting",
      moduleId: "galvo/test_circle",
      caseId: "test_sample",
      caseName: "1. Prepare the sample",
      dialogBox: {
        title_bar: "Prepare the sample",
        dialog_text: "Put the coupon under the objective.",
        visible: true,
        id: "dialog-6",
        pass_fail: false,
      },
    };
    const working: ShownStep = {
      state: "working",
      moduleId: "galvo/test_circle",
      runningCase: {
        caseId: "test_draw",
        name: "2. Draw the circles",
        progress: null,
      },
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={waiting} />
      </I18nextProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Show the 2 steps" }));

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={working} />
      </I18nextProvider>,
    );

    expect(screen.getByRole("button", { name: "Hide the steps" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows the next step from its top, wherever the last one was scrolled to", () => {
    const run = {
      status: "run",
      modules: {
        "galvo/test_circle": {
          name: "Circle tracking",
          cases: {
            test_sample: { name: "1. Prepare the sample", status: "passed", msg: null },
            test_scope: { name: "2. Connect the oscilloscope", status: "run", msg: null },
          },
        },
      },
    } as unknown as TestRunI;
    const sample: ShownStep = {
      state: "waiting",
      moduleId: "galvo/test_circle",
      caseId: "test_sample",
      caseName: "1. Prepare the sample",
      dialogBox: {
        title_bar: "Prepare the sample",
        dialog_text: "Put the coupon under the objective.",
        visible: true,
        id: "dialog-7",
        pass_fail: false,
      },
    };
    const scope: ShownStep = {
      state: "waiting",
      moduleId: "galvo/test_circle",
      caseId: "test_scope",
      caseName: "2. Connect the oscilloscope",
      dialogBox: {
        title_bar: "Connect the oscilloscope",
        dialog_text: "Plug channel A on pin 6.",
        visible: true,
        id: "dialog-8",
        pass_fail: false,
      },
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={sample} />
      </I18nextProvider>,
    );
    const scrolled = screen.getByText("Put the coupon under the objective.").closest(
      ".overflow-y-auto",
    ) as HTMLElement;
    scrolled.scrollTop = 240;

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <StepPanel run={run} step={scope} />
      </I18nextProvider>,
    );

    const shown = screen.getByText("Plug channel A on pin 6.").closest(
      ".overflow-y-auto",
    ) as HTMLElement;
    expect(shown.scrollTop).toBe(0);
  });
});
