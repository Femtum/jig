// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { describe, expect, test } from "vitest";

import type { TestRunI } from "@/jig_test_view/SuiteList";

import { stepToShow } from "./shownStep";

describe("stepToShow", () => {
  test(`given a run waiting on a step and the panel closed,
 when the step to show is looked up,
 then it is the step to answer`, () => {
    const run = {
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
    const shownOn = null;

    const step = stepToShow(run, shownOn);

    expect(step).toEqual({
      state: "waiting",
      moduleId: "galvo/test_circle.py",
      caseId: "test_sample",
      caseName: "Prepare the sample",
      dialogBox: {
        dialog_text: "Put the coupon under the objective.",
        visible: true,
        id: "dialog-1",
        pass_fail: false,
      },
    });
  });

  test(`given a step answered and its case still running, the panel open,
 when the step to show is looked up,
 then it is that case at work`, () => {
    const run = {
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
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toEqual({
      state: "working",
      moduleId: "galvo/test_circle.py",
      runningCase: {
        caseId: "test_sample",
        name: "Prepare the sample",
        progress: null,
      },
    });
  });

  test(`given a case running in the next section, the panel open on the last one,
 when the step to show is looked up,
 then it is that case at work in its own section`, () => {
    const run = {
      status: "run",
      start_time: 1797531527,
      modules: {
        "galvo/test_circle.py": {
          status: "passed",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "passed",
              name: "Prepare the sample",
              dialog_box: {},
            },
          },
        },
        "galvo/test_square.py": {
          status: "run",
          name: "Square tracking",
          cases: {
            test_draw: {
              status: "run",
              name: "Draw the squares",
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toEqual({
      state: "working",
      moduleId: "galvo/test_square.py",
      runningCase: {
        caseId: "test_draw",
        name: "Draw the squares",
        progress: null,
      },
    });
  });

  test(`given a case at work that counts its frames,
 when the step to show is looked up,
 then it is that case with its count`, () => {
    const run = {
      status: "run",
      start_time: 1797531527,
      modules: {
        "camera/test_camera_vibration.py": {
          status: "run",
          name: "Camera vibration",
          cases: {
            test_vibration: {
              status: "run",
              name: "Sample at rest",
              dialog_box: {},
              progress: { label: "Frames acquired", done: 213, total: 400 },
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = {
      runStartTime: 1797531527,
      moduleId: "camera/test_camera_vibration.py",
    };

    const step = stepToShow(run, shownOn);

    expect(step).toEqual({
      state: "working",
      moduleId: "camera/test_camera_vibration.py",
      runningCase: {
        caseId: "test_vibration",
        name: "Sample at rest",
        progress: { label: "Frames acquired", done: 213, total: 400 },
      },
    });
  });

  test(`given a run between two cases, the panel open,
 when the step to show is looked up,
 then it is the test at work in the section shown, on no case`, () => {
    const run = {
      status: "run",
      start_time: 1797531527,
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "passed",
              name: "Prepare the sample",
              dialog_box: {},
            },
            test_draw: {
              status: "ready",
              name: "Draw the circles",
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toEqual({
      state: "working",
      moduleId: "galvo/test_circle.py",
      runningCase: null,
    });
  });

  test(`given a run that has asked nothing yet, the panel closed,
 when the step to show is looked up,
 then there is none`, () => {
    const run = {
      status: "run",
      start_time: 1797531527,
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_draw: {
              status: "run",
              name: "Draw the circles",
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = null;

    const step = stepToShow(run, shownOn);

    expect(step).toBeNull();
  });

  test(`given another run at work that has asked nothing, the panel open on the last run,
 when the step to show is looked up,
 then there is none`, () => {
    const run = {
      status: "run",
      start_time: 1797531999,
      modules: {
        "galvo/test_circle.py": {
          status: "run",
          name: "Circle tracking",
          cases: {
            test_draw: {
              status: "run",
              name: "Draw the circles",
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toBeNull();
  });

  test(`given a run that ended, the panel open,
 when the step to show is looked up,
 then there is none`, () => {
    const run = {
      status: "passed",
      start_time: 1797531527,
      modules: {
        "galvo/test_circle.py": {
          status: "passed",
          name: "Circle tracking",
          cases: {
            test_sample: {
              status: "passed",
              name: "Prepare the sample",
              dialog_box: {},
            },
          },
        },
      },
    } as unknown as TestRunI;
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toBeNull();
  });

  test(`given a run stopped while a step waits, the panel open,
 when the step to show is looked up,
 then there is none`, () => {
    const run = {
      status: "stopped",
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
    const shownOn = { runStartTime: 1797531527, moduleId: "galvo/test_circle.py" };

    const step = stepToShow(run, shownOn);

    expect(step).toBeNull();
  });
});
