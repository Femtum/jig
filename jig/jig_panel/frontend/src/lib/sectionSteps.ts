// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import type { TestRunI } from "@/jig_test_view/SuiteList";

/** One case of the section being run, as the step panel lists it. */
export interface SectionStep {
  caseId: string;
  name: string;
  status: string;
  /** The case's first message, such as "Done on … by …" for a resumed step. */
  note?: string;
}

export interface SectionSteps {
  name: string;
  steps: SectionStep[];
  /** Cases that ended passed. */
  done: number;
}

const PASSED = "passed";

/**
 * The cases of the module a dialog belongs to, in the order they run.
 * @param {TestRunI} run - The run document.
 * @param {string} moduleId - The module of the waiting case.
 * @returns {SectionSteps | null} Its steps, or null if the module is unknown.
 */
export function sectionSteps(run: TestRunI, moduleId: string): SectionSteps | null {
  const module = run.modules?.[moduleId];
  if (!module) {
    return null;
  }
  const steps = Object.entries(module.cases ?? {}).map(([caseId, testCase]) => ({
    caseId,
    name: testCase.name,
    status: testCase.status,
    note: Array.isArray(testCase.msg) ? testCase.msg[0] : undefined,
  }));
  return {
    name: module.name,
    steps,
    done: steps.filter((step) => step.status === PASSED).length,
  };
}
