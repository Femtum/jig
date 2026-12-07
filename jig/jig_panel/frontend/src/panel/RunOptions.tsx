// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  NO_RUN_OPTIONS,
  chooseRunOption,
  fetchRunOptions,
  type RunOption,
  type RunOptionChoice,
  type RunOptionsState,
} from "@/lib/runOptions";
import { cn } from "@/lib/utils";

interface RunOptionsProps {
  /** True while a run is going: its options were fixed when it started. */
  isDisabled: boolean;
}

/**
 * The options the next run is started with, in the header of the panel: one
 * group of buttons per option, the chosen one pressed.
 *
 * The server keeps the choices, so they are read again whenever this window
 * comes back to the front or a run starts or ends: another device showing
 * the panel may have changed them.
 *
 * Renders nothing when the test project declares no run option.
 *
 * @param {RunOptionsProps} props - Whether a run is going.
 * @returns {React.ReactElement | null} The groups of buttons.
 */
export function RunOptions(
  props: Readonly<RunOptionsProps>,
): React.ReactElement | null {
  const { t } = useTranslation();
  const [state, setState] = React.useState<RunOptionsState>(NO_RUN_OPTIONS);
  // Reads and changes overlap: a read started by the window coming to the
  // front can be answered after a change made meanwhile. Only the request
  // made last is heard, whether it is answered or fails.
  const lastRequest = React.useRef(0);

  const hearLast = React.useCallback(
    (
      request: Promise<RunOptionsState>,
      onFailure: (failure: Error) => void,
    ): void => {
      const number = ++lastRequest.current;
      request
        .then((answer) => {
          if (number === lastRequest.current) {
            setState(answer);
          }
        })
        .catch((failure: Error) => {
          if (number === lastRequest.current) {
            onFailure(failure);
          }
        });
    },
    [],
  );

  const load = React.useCallback(() => {
    hearLast(fetchRunOptions(), (failure) =>
      console.error("Loading run options failed:", failure),
    );
  }, [hearLast]);

  React.useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
    };
  }, [props.isDisabled, load]);

  const choose = (option: RunOption, choice: RunOptionChoice) => {
    hearLast(chooseRunOption(option.name, choice.value), (failure) => {
      toast.error(t("runOption.changeFailed", { option: option.label }), {
        description: failure.message,
      });
      // A change made just before may have been stored and its answer not
      // heard: the server says what is chosen now.
      load();
    });
  };

  if (state.options.length === 0) {
    return null;
  }

  return (
    <>
      {state.options.map((option) => (
        <fieldset
          key={option.name}
          className="m-0 flex shrink-0 items-center gap-1.5 border-0 p-0"
          disabled={props.isDisabled}
        >
          <legend className="sr-only">{option.label}</legend>
          <span
            aria-hidden="true"
            className="hidden whitespace-nowrap text-xs text-muted-foreground xl:inline"
          >
            {option.label}
          </span>
          <div className="inline-flex rounded-md border bg-muted p-0.5">
            {option.choices.map((choice) => (
              <RunOptionButton
                key={choice.value}
                choice={choice}
                isChosen={choice.value === option.value}
                onChoose={() => choose(option, choice)}
              />
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}

interface RunOptionButtonProps {
  choice: RunOptionChoice;
  isChosen: boolean;
  onChoose: () => void;
}

function RunOptionButton(props: Readonly<RunOptionButtonProps>): React.ReactElement {
  return (
    <button
      type="button"
      aria-pressed={props.isChosen}
      title={props.choice.description || undefined}
      onClick={props.isChosen ? undefined : props.onChoose}
      className={cn(
        "rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-60",
        props.isChosen
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {props.choice.label}
    </button>
  );
}

export default RunOptions;
