// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React from "react";

import { Progress } from "@/components/ui/progress";
import type { CaseProgress } from "@/lib/caseProgress";

export function CaseProgressBar(
  props: Readonly<{ progress: CaseProgress }>,
): JSX.Element {
  const { label, done, total } = props.progress;
  const count = `${done} / ${total}`;
  return (
    <div className="flex flex-col gap-1.5 py-1 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {count}
        </span>
      </div>
      <Progress
        value={(100 * done) / total}
        aria-label={label}
        aria-valuenow={done}
        aria-valuemax={total}
        aria-valuetext={count}
      />
    </div>
  );
}
