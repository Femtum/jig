// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { requestJson, withJsonBody } from "@/lib/panelRequest";

/** One of the values a run option can take, as the test project declared it. */
export interface RunOptionChoice {
  value: string;
  label: string;
  description: string;
}

/** A choice the operator makes in the panel, with the one runs are started with. */
export interface RunOption {
  name: string;
  label: string;
  choices: RunOptionChoice[];
  default: string;
  value: string;
}

/** What the server knows of run options; none when the project declares none. */
export interface RunOptionsState {
  options: RunOption[];
}

export const NO_RUN_OPTIONS: RunOptionsState = { options: [] };

const RUN_OPTIONS_URL = "/api/run-options";

export const fetchRunOptions = (): Promise<RunOptionsState> =>
  requestJson<RunOptionsState>(RUN_OPTIONS_URL);

export const chooseRunOption = (
  name: string,
  value: string,
): Promise<RunOptionsState> =>
  requestJson<RunOptionsState>(
    `${RUN_OPTIONS_URL}/${encodeURIComponent(name)}`,
    withJsonBody("PUT", { value }),
  );
