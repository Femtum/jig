// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import type { TestRunI } from "@/jig_test_view/SuiteList";

import { runningProgress, type CaseProgress } from "./caseProgress";
import { findPendingDialog, type PendingDialog } from "./pendingDialog";

const RUNNING = "run";

export interface RunningCase {
  caseId: string;
  name: string;
  progress: CaseProgress | null;
}

export interface WaitingStep extends PendingDialog {
  state: "waiting";
}

/** The test at work between two steps; on no case while it moves to the next one. */
export interface WorkingStep {
  state: "working";
  moduleId: string;
  runningCase: RunningCase | null;
}

export type ShownStep = WaitingStep | WorkingStep;

/** What an open panel was last shown on. */
export interface ShownOn {
  runStartTime: number | undefined;
  moduleId: string;
}

function findRunningCase(run: TestRunI): Omit<WorkingStep, "state"> | null {
  for (const [moduleId, module] of Object.entries(run.modules ?? {})) {
    for (const [caseId, testCase] of Object.entries(module.cases ?? {})) {
      if (testCase.status === RUNNING) {
        return {
          moduleId,
          runningCase: {
            caseId,
            name: testCase.name,
            progress: runningProgress(testCase),
          },
        };
      }
    }
  }
  return null;
}

/**
 * What the step panel shows, null when it is closed.
 *
 * The panel opens on the first step a run waits on and stays until that run
 * ends: between two steps it tells what the test is doing, rather than
 * closing and opening again.
 * @param {TestRunI} run - The live run document.
 * @param {ShownOn | null} shownOn - What the panel shows, null while closed.
 * @returns {ShownStep | null} The step to show.
 */
export function stepToShow(run: TestRunI, shownOn: ShownOn | null): ShownStep | null {
  if (run.status !== RUNNING) {
    return null;
  }
  const pending = findPendingDialog(run);
  if (pending) {
    return { state: "waiting", ...pending };
  }
  if (shownOn === null || shownOn.runStartTime !== run.start_time) {
    return null;
  }
  return {
    state: "working",
    ...(findRunningCase(run) ?? { moduleId: shownOn.moduleId, runningCase: null }),
  };
}
