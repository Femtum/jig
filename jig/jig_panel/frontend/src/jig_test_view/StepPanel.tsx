// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React, { useEffect } from "react";
import { Square } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { stopRun } from "@/lib/dialogAnswer";
import type { PendingDialog } from "@/lib/pendingDialog";
import { sectionSteps } from "@/lib/sectionSteps";
import { cn } from "@/lib/utils";

import { StepCard } from "./StepCard";
import type { TestRunI } from "./SuiteList";
import { TestStatus } from "./TestStatus";

/** On the body while the panel is open, so the page leaves room for it. */
export const STEP_PANEL_OPEN_CLASS = "step-panel-open";

interface StepPanelProps {
  run: TestRunI;
  pending: PendingDialog;
}

/**
 * The step a test waits on, docked beside the page instead of a pop-up.
 *
 * Above the step, the section it belongs to: every step with its state, the
 * one waiting highlighted, and how many are done. On a wide screen the page
 * stays readable beside it; on a tablet in portrait it takes the width.
 *
 * @param {StepPanelProps} props - The run and the dialog waiting in it.
 * @returns {JSX.Element} The panel.
 */
export function StepPanel(props: Readonly<StepPanelProps>): JSX.Element {
  const { t } = useTranslation();
  const { pending } = props;
  const section = sectionSteps(props.run, pending.moduleId);

  useEffect(() => {
    document.body.classList.add(STEP_PANEL_OPEN_CLASS);
    return () => document.body.classList.remove(STEP_PANEL_OPEN_CLASS);
  }, []);

  return (
    <aside
      aria-label={t("stepPanel.label")}
      className="fixed inset-x-0 top-[50px] bottom-0 z-30 flex flex-col border-l bg-card shadow-lg lg:left-auto lg:w-[34rem]"
    >
      <header className="space-y-2 border-b px-5 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{section?.name ?? pending.caseName}</p>
            {section && (
              <p className="text-sm text-muted-foreground">
                {t("stepPanel.progress", {
                  done: section.done,
                  total: section.steps.length,
                })}
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => void stopRun()}
          >
            <Square aria-hidden="true" />
            {t("stepPanel.stop")}
          </Button>
        </div>
        {section && section.steps.length > 0 && (
          <Progress value={(100 * section.done) / section.steps.length} />
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        {section && section.steps.length > 1 && (
          <ol className="border-b px-3 py-2">
            {section.steps.map((step) => {
              const current = step.caseId === pending.caseId;
              return (
                <li
                  key={step.caseId}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm",
                    current && "bg-primary/10 font-medium",
                    !current && step.status === "ready" && "text-muted-foreground",
                  )}
                >
                  <TestStatus status={step.status} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{step.name}</span>
                    {step.note && step.status === "passed" && (
                      <span className="block truncate text-xs font-normal text-muted-foreground">
                        {step.note}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <div className="px-5 pt-4 pb-2">
          <StepCard
            key={pending.dialogBox.id}
            dialogBox={pending.dialogBox}
            caseName={pending.caseName}
          />
        </div>
      </div>
    </aside>
  );
}
