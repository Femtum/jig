// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";

import { stepToShow, type ShownOn, type ShownStep } from "@/lib/shownStep";
import { usePanel } from "@/panel/PanelContext";

import { StepPanel } from "./StepPanel";
import type { TestRunI } from "./SuiteList";

function useShownStep(run: TestRunI): ShownStep | null {
  // The run document forgets a step once answered, so that the panel is open,
  // and on which run, is remembered here.
  const [shownOn, setShownOn] = React.useState<ShownOn | null>(null);
  const step = stepToShow(run, shownOn);
  const nowOn = step && { runStartTime: run.start_time, moduleId: step.moduleId };
  if (
    nowOn?.runStartTime !== shownOn?.runStartTime ||
    nowOn?.moduleId !== shownOn?.moduleId
  ) {
    setShownOn(nowOn);
  }
  return step;
}

/**
 * Shows the step a running test is waiting on, on every panel route.
 *
 * A test blocks until the operator answers, so the step must never depend on
 * the test tree being unfolded or on the page being displayed. This host stays
 * mounted outside SuiteList / group pages and reads the pending interaction
 * straight from the run document. The step is docked beside the page
 * (`StepPanel`) rather than shown in a pop-up, and the panel stays there from
 * the run's first step to its end.
 */
export function DialogBoxHost(): React.ReactElement | null {
  const { testRunData } = usePanel();
  const step = useShownStep(testRunData);

  if (!step) {
    return null;
  }

  return <StepPanel run={testRunData} step={step} />;
}

export default DialogBoxHost;
