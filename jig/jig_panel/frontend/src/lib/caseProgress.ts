// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** How far a case is through a long task, as `jig.ProgressBar` writes it. */
export interface CaseProgress {
  label: string;
  done: number;
  total: number;
}

const RUNNING = "run";

/**
 * The progress of a case at work. A case that failed or was stopped half-way
 * keeps its last count in the run document, where it is no longer progress.
 */
export function runningProgress(testCase: {
  status: string;
  progress?: CaseProgress | null;
}): CaseProgress | null {
  return testCase.status === RUNNING ? (testCase.progress ?? null) : null;
}
