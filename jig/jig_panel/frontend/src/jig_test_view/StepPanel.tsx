// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CircleStop,
  GripVertical,
  LoaderCircle,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { stopRun } from "@/lib/dialogAnswer";
import { sectionSteps } from "@/lib/sectionSteps";
import type { RunningCase, ShownStep } from "@/lib/shownStep";
import {
  clampPanelWidth,
  readPanelWidth,
  savePanelWidth,
} from "@/lib/stepPanelWidth";
import { cn } from "@/lib/utils";

import { CaseProgressBar } from "./CaseProgressBar";
import { StepCard } from "./StepCard";
import type { TestRunI } from "./SuiteList";
import { TestStatus } from "./TestStatus";

/** On the body while the panel is open, so the page leaves room for it. */
export const STEP_PANEL_OPEN_CLASS = "step-panel-open";
/** The panel's width, read by the page's stylesheet. */
export const STEP_PANEL_WIDTH_VARIABLE = "--step-panel-width";

/** Below this window width the panel takes the whole width (tablet in portrait). */
const WIDE_WINDOW = 1024;
const KEYBOARD_RESIZE_STEP = 32;
const WORKING_CONTENT = "working";
const STEP_ENTRANCE =
  "animate-in duration-200 fade-in slide-in-from-right-2 motion-reduce:animate-none";

interface StepPanelProps {
  run: TestRunI;
  step: ShownStep;
}

function WorkingNotice(
  props: Readonly<{ runningCase: RunningCase | null }>,
): JSX.Element {
  const { t } = useTranslation();
  const { runningCase } = props;
  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold leading-snug">
          {runningCase?.name ?? t("stepPanel.working")}
        </h2>
        <p className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin text-primary"
          />
          {t("stepPanel.nothingToDo")}
        </p>
      </div>
      {/* Outside the status, which a screen reader reads out at each change. */}
      {runningCase?.progress && (
        <CaseProgressBar progress={runningCase.progress} />
      )}
    </div>
  );
}

/**
 * The step a test waits on, docked beside the page instead of a pop-up.
 *
 * The operator can widen or narrow it from its left edge (mouse, touch or
 * arrow keys; the width is remembered) and hide it behind a small button to
 * look at the page, a test never answering itself meanwhile and the step
 * keeping what was entered. Above the step,
 * the section it belongs to: how many steps are done and, unfolded, every
 * step with its state. Folded by default on a wide screen, where the test
 * tree beside the panel already lists them.
 *
 * Between two steps the panel stays and tells what the test is doing; the
 * next step takes its place there.
 *
 * @param {StepPanelProps} props - The run and the step to show.
 * @returns {JSX.Element} The panel, with the button that reopens it once hidden.
 */
export function StepPanel(props: Readonly<StepPanelProps>): JSX.Element {
  const { t } = useTranslation();
  const { step } = props;
  const section = sectionSteps(props.run, step.moduleId);
  const shown =
    step.state === "waiting"
      ? {
          content: step.dialogBox.id,
          caseId: step.caseId,
          state: t("stepPanel.waiting"),
          name: step.dialogBox.title_bar ?? step.caseName,
        }
      : {
          content: WORKING_CONTENT,
          caseId: step.runningCase?.caseId,
          state: t("stepPanel.working"),
          name: step.runningCase?.name,
        };
  const [width, setWidth] = useState(() =>
    clampPanelWidth(readPanelWidth(), window.innerWidth),
  );
  const [hidden, setHidden] = useState(false);
  const [stepsShown, setStepsShown] = useState(() => window.innerWidth < WIDE_WINDOW);
  const [lastContent, setLastContent] = useState(shown.content);

  if (shown.content !== lastContent) {
    setLastContent(shown.content);
    // A test is blocked on a new step: the panel comes back by itself.
    if (step.state === "waiting") {
      setHidden(false);
    }
  }

  useEffect(() => {
    if (hidden) {
      return undefined;
    }
    document.body.classList.add(STEP_PANEL_OPEN_CLASS);
    document.body.style.setProperty(STEP_PANEL_WIDTH_VARIABLE, `${width}px`);
    return () => {
      document.body.classList.remove(STEP_PANEL_OPEN_CLASS);
      document.body.style.removeProperty(STEP_PANEL_WIDTH_VARIABLE);
    };
  }, [hidden, width]);

  const resizeTo = (asked: number) => setWidth(clampPanelWidth(asked, window.innerWidth));

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const move = (moved: PointerEvent) => resizeTo(window.innerWidth - moved.clientX);
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      setWidth((current) => {
        savePanelWidth(current);
        return current;
      });
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };

  const resizeWithKeys = (event: React.KeyboardEvent) => {
    const change = { ArrowLeft: KEYBOARD_RESIZE_STEP, ArrowRight: -KEYBOARD_RESIZE_STEP }[
      event.key as "ArrowLeft" | "ArrowRight"
    ];
    if (change) {
      event.preventDefault();
      const next = clampPanelWidth(width + change, window.innerWidth);
      setWidth(next);
      savePanelWidth(next);
    }
  };

  return (
    <>
      {hidden && (
        <Button
          size="lg"
          className="fixed right-4 bottom-4 z-30 h-12 max-w-[min(28rem,calc(100vw-2rem))] shadow-lg"
          onClick={() => setHidden(false)}
        >
          <PanelRightOpen aria-hidden="true" />
          <span className="truncate">
            {shown.name ? `${shown.state}: ${shown.name}` : shown.state}
          </span>
        </Button>
      )}
      {/* Hidden, the panel stays mounted: the step keeps what the operator
          entered. Tailwind is loaded without Preflight, so the attribute
          alone would lose to `flex`. */}
      <aside
        hidden={hidden}
        aria-label={t("stepPanel.label")}
        style={{ [STEP_PANEL_WIDTH_VARIABLE as string]: `${width}px` }}
        className={cn(
          "fixed inset-x-0 top-[50px] bottom-0 z-30 flex flex-col border-l bg-card shadow-lg lg:left-auto lg:w-[var(--step-panel-width)]",
          hidden && "hidden",
        )}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t("stepPanel.resize")}
          aria-valuenow={width}
          tabIndex={0}
          onPointerDown={startDrag}
          onKeyDown={resizeWithKeys}
          className="group absolute inset-y-0 -left-2 hidden w-4 cursor-col-resize touch-none items-center justify-center outline-none lg:flex"
        >
          <span className="flex h-12 w-2.5 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm group-hover:bg-muted group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50">
            <GripVertical aria-hidden="true" className="size-3" />
          </span>
        </div>

        <header className="space-y-2 border-b px-5 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{section?.name ?? shown.name}</p>
              {section && (
                <p className="text-sm text-muted-foreground">
                  {t("stepPanel.progress", {
                    done: section.done,
                    total: section.steps.length,
                  })}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void stopRun()}
              >
                <CircleStop aria-hidden="true" />
                {t("stepPanel.stop")}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("stepPanel.hide")}
                title={t("stepPanel.hide")}
                onClick={() => setHidden(true)}
              >
                <PanelRightClose aria-hidden="true" />
              </Button>
            </div>
          </div>
          {section && section.steps.length > 0 && (
            <Progress value={(100 * section.done) / section.steps.length} />
          )}
          {section && section.steps.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 text-muted-foreground"
              aria-expanded={stepsShown}
              onClick={() => setStepsShown(!stepsShown)}
            >
              {stepsShown ? (
                <ChevronUp aria-hidden="true" />
              ) : (
                <ChevronDown aria-hidden="true" />
              )}
              {stepsShown
                ? t("stepPanel.hideSteps")
                : t("stepPanel.showSteps", { count: section.steps.length })}
            </Button>
          )}
        </header>

        {/* Keyed: a new step starts empty and at its top, wherever the last
            one was scrolled to. */}
        <div key={shown.content} className="flex-1 overflow-y-auto">
          {section && stepsShown && (
            <ol className="border-b px-3 py-2">
              {section.steps.map((sectionStep) => {
                const current = sectionStep.caseId === shown.caseId;
                return (
                  <li
                    key={sectionStep.caseId}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm",
                      current && "bg-primary/10 font-medium",
                      !current && sectionStep.status === "ready" && "text-muted-foreground",
                    )}
                  >
                    <TestStatus status={sectionStep.status} className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{sectionStep.name}</span>
                      {sectionStep.note && sectionStep.status === "passed" && (
                        <span className="block truncate text-xs font-normal text-muted-foreground">
                          {sectionStep.note}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className={cn("px-5 pt-4 pb-2", STEP_ENTRANCE)}>
            {step.state === "waiting" ? (
              <StepCard dialogBox={step.dialogBox} caseName={step.caseName} />
            ) : (
              <WorkingNotice runningCase={step.runningCase} />
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
