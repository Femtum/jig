// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";

import { findPendingDialog } from "@/lib/pendingDialog";
import { usePanel } from "@/panel/PanelContext";

import { StepPanel } from "./StepPanel";

/**
 * Shows the step a running test is waiting on, on every panel route.
 *
 * A test blocks until the operator answers, so the step must never depend on
 * the test tree being unfolded or on the page being displayed. This host stays
 * mounted outside SuiteList / group pages and reads the pending interaction
 * straight from the run document. The step is docked beside the page
 * (`StepPanel`) rather than shown in a pop-up.
 */
export function DialogBoxHost(): React.ReactElement | null {
  const { testRunData } = usePanel();
  const pending = findPendingDialog(testRunData);

  if (!pending) {
    return null;
  }

  return <StepPanel run={testRunData} pending={pending} />;
}

export default DialogBoxHost;
