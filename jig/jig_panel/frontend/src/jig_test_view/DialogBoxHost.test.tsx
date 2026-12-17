// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { PanelProvider, type PanelContextValue } from "@/panel/PanelContext";

import { DialogBoxHost } from "./DialogBoxHost";
import type { TestRunI } from "./SuiteList";
import type { Case } from "./TestSuite";

vi.mock("./DialogBox", () => ({
  StartConfirmationDialog: ({
    title_bar,
    dialog_text,
  }: {
    title_bar?: string;
    dialog_text: string;
  }) => (
    <div data-testid="confirmation-dialog">
      <h1>{title_bar}</h1>
      <p>{dialog_text}</p>
    </div>
  ),
  WidgetType: {},
}));

afterEach(cleanup);

const panelValue = (testRunData: TestRunI): PanelContextValue => ({
  testRunData,
  rows: [],
  syncDocumentId: "sync",
  appConfig: null,
  manualCollectMode: false,
  selectedTests: [],
  onTestsSelectionChange: () => undefined,
  ultrawide: false,
  useDebugInfo: false,
  runSection: () => undefined,
  lastRunStatus: "ready",
});

const caseStub = (overrides: Partial<Case> = {}): Case => ({
  status: "run",
  name: "test_insert_dut",
  start_time: 0,
  stop_time: 0,
  assertion_msg: null,
  msg: null,
  measurements: [],
  artifact: {},
  dialog_box: {
    dialog_text: "Insert the DUT and confirm.",
    visible: true,
    id: "dlg-1",
    pass_fail: false,
  },
  ...overrides,
});

const renderHost = (testCase: Case, section: string[] = ["Default"]) =>
  render(
    <PanelProvider
      value={panelValue({
        status: "run",
        modules: {
          "prompts/test_1_confirm.py": {
            status: "run",
            name: "Prompts",
            start_time: 0,
            stop_time: 0,
            artifact: {},
            section,
            cases: { test_confirm: testCase },
          },
        },
      })}
    >
      <DialogBoxHost />
    </PanelProvider>,
  );

describe("DialogBoxHost", () => {
  test(`given a running test waiting on a dialog inside a folded section,
 when the host is mounted outside the test tree,
 then the dialog is shown without unfolding anything`, () => {
    renderHost(caseStub());

    expect(screen.getByRole("complementary")).toHaveTextContent(
      "Insert the DUT and confirm.",
    );
  });

  test(`given a dialog without its own title,
 when it is shown,
 then the case name is used as title`, () => {
    renderHost(caseStub());

    expect(screen.getByRole("heading")).toHaveTextContent("test_insert_dut");
  });

  test(`given no test waiting on a dialog,
 when the host is mounted,
 then no dialog is shown`, () => {
    renderHost(caseStub({ status: "passed" }));

    expect(screen.queryByRole("complementary")).toBeNull();
  });

  test(`given a step the operator just answered,
 when the run document no longer holds its dialog,
 then the panel stays in place and tells the case at work`, () => {
    const waiting = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "run",
              name: "Prepare the sample",
              dialog_box: {
                dialog_text: "Put the coupon under the objective.",
                visible: true,
                id: "dialog-1",
                pass_fail: false,
              },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const working = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: { status: "passed", name: "Prepare the sample", dialog_box: {} },
            test_draw: { status: "run", name: "Draw the circles", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;
    const view = render(
      <PanelProvider value={panelValue(waiting)}>
        <DialogBoxHost />
      </PanelProvider>,
    );
    const panel = screen.getByRole("complementary");

    view.rerender(
      <PanelProvider value={panelValue(working)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    expect(screen.getByRole("complementary")).toBe(panel);
    expect(screen.getByRole("status")).toHaveTextContent("Draw the circles");
  });

  test(`given the test at work between two steps,
 when the next step waits,
 then the same panel shows it`, () => {
    const waiting = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "run",
              name: "Prepare the sample",
              dialog_box: {
                dialog_text: "Put the coupon under the objective.",
                visible: true,
                id: "dialog-1",
                pass_fail: false,
              },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const working = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: { status: "passed", name: "Prepare the sample", dialog_box: {} },
            test_scope: { status: "run", name: "Connect the oscilloscope", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;
    const waitingAgain = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: { status: "passed", name: "Prepare the sample", dialog_box: {} },
            test_scope: {
              status: "run",
              name: "Connect the oscilloscope",
              dialog_box: {
                dialog_text: "Plug channel A on pin 6.",
                visible: true,
                id: "dialog-2",
                pass_fail: false,
              },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const view = render(
      <PanelProvider value={panelValue(waiting)}>
        <DialogBoxHost />
      </PanelProvider>,
    );
    const panel = screen.getByRole("complementary");
    view.rerender(
      <PanelProvider value={panelValue(working)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    view.rerender(
      <PanelProvider value={panelValue(waitingAgain)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    expect(screen.getByRole("complementary")).toBe(panel);
    expect(screen.getByRole("complementary")).toHaveTextContent(
      "Plug channel A on pin 6.",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  test(`given the test at work between two steps,
 when the run ends,
 then the panel closes`, () => {
    const waiting = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "run",
              name: "Prepare the sample",
              dialog_box: {
                dialog_text: "Put the coupon under the objective.",
                visible: true,
                id: "dialog-1",
                pass_fail: false,
              },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const working = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: { status: "run", name: "Prepare the sample", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;
    const ended = {
      status: "passed",
      modules: {
        "galvo/test_circle.py": {
          status: "passed",
          name: "Circle tracking",
          cases: {
            test_sample: { status: "passed", name: "Prepare the sample", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;
    const view = render(
      <PanelProvider value={panelValue(waiting)}>
        <DialogBoxHost />
      </PanelProvider>,
    );
    view.rerender(
      <PanelProvider value={panelValue(working)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    view.rerender(
      <PanelProvider value={panelValue(ended)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    expect(screen.queryByRole("complementary")).toBeNull();
  });

  test(`given the panel open on a run whose end was never shown,
 when the next run is at work, having asked nothing,
 then the panel closes`, () => {
    const waiting = {
      status: "run",
      start_time: 1797531527,
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "run",
              name: "Prepare the sample",
              dialog_box: {
                dialog_text: "Put the coupon under the objective.",
                visible: true,
                id: "dialog-1",
                pass_fail: false,
              },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const nextRun = {
      status: "run",
      start_time: 1797531999,
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_draw: { status: "run", name: "Draw the circles", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;
    const view = render(
      <PanelProvider value={panelValue(waiting)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    view.rerender(
      <PanelProvider value={panelValue(nextRun)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    expect(screen.queryByRole("complementary")).toBeNull();
  });

  test(`given a run that has asked the operator nothing,
 when one of its cases runs,
 then the panel stays closed`, () => {
    const working = {
      status: "run",
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_draw: { status: "run", name: "Draw the circles", dialog_box: {} },
          },
        },
      },
    } as unknown as TestRunI;

    render(
      <PanelProvider value={panelValue(working)}>
        <DialogBoxHost />
      </PanelProvider>,
    );

    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
