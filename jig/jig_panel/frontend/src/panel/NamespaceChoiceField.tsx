// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { useTranslation } from "react-i18next";

import {
  fetchFieldOptions,
  missingDependencies,
  type NamespaceField,
  type NamespaceFieldOption,
} from "@/lib/namespaces";

interface NamespaceChoiceFieldProps {
  field: NamespaceField;
  /** Every field of the form, to name the ones this choice waits for. */
  fields: NamespaceField[];
  /** The values typed so far, this one included. */
  values: Record<string, string>;
  className: string;
  onChange: (value: string) => void;
  /** Told true while the value shown has yet to be checked against a new list. */
  onUncheckedChange: (isUnchecked: boolean) => void;
}

type Choices =
  | { status: "waiting" }
  | { status: "loading" }
  | { status: "loaded"; options: NamespaceFieldOption[] }
  | { status: "failed"; problem: string };

/** How long the values a choice depends on must rest before the list is asked again. */
export const CHOICES_DELAY_MS = 500;

/**
 * A value of a namespace picked from a list the test project gives.
 *
 * The list is asked for when the form opens, if the values it depends on are
 * filled in, and again a moment after one of them stops changing, so the
 * project is not asked about a value half typed. Retry asks at once.
 *
 * A value the list does not hold is dropped only when the values it depends
 * on are no longer the ones the form opened on. Until then it is kept and
 * shown as stored: the project may only be unable to list it right now.
 *
 * Between such a change and the answer about it, the value shown was chosen
 * for other values and may not exist for these: the form is told, so it
 * does not save the two together.
 *
 * @param {NamespaceChoiceFieldProps} props - The value and the form around it.
 * @returns {React.ReactElement} The list, and what is wrong with it if anything.
 */
export function NamespaceChoiceField(
  props: Readonly<NamespaceChoiceFieldProps>,
): React.ReactElement {
  const { t } = useTranslation();
  const { field, fields, values, className, onChange, onUncheckedChange } = props;
  const [choices, setChoices] = React.useState<Choices>({ status: "waiting" });
  const [attempt, setAttempt] = React.useState(0);
  const [answeredKey, setAnsweredKey] = React.useState<string | null>(null);
  const selectId = React.useId();
  const latest = React.useRef({ values, onChange, onUncheckedChange });
  latest.current = { values, onChange, onUncheckedChange };

  const missing = missingDependencies(field, values);
  const isWaiting = missing.length > 0;
  const dependencyKey = JSON.stringify(
    field.options_depend_on.map((name) => values[name] ?? ""),
  );
  const openedOnKey = React.useRef(dependencyKey);
  const lastSeenKey = React.useRef(dependencyKey);
  const isUnchecked =
    !isWaiting &&
    openedOnKey.current !== dependencyKey &&
    answeredKey !== dependencyKey;

  React.useEffect(() => {
    latest.current.onUncheckedChange(isUnchecked);
    return () => latest.current.onUncheckedChange(false);
  }, [isUnchecked]);

  React.useEffect(() => {
    const isTyping = lastSeenKey.current !== dependencyKey;
    lastSeenKey.current = dependencyKey;
    if (isWaiting) {
      setChoices({ status: "waiting" });
      return undefined;
    }
    let isStale = false;
    const hasMovedOn = openedOnKey.current !== dependencyKey;
    setChoices({ status: "loading" });
    setAnsweredKey(null);
    const timer = setTimeout(
      () => {
        fetchFieldOptions(field.name, latest.current.values)
          .then((options) => {
            if (isStale) {
              return;
            }
            setChoices({ status: "loaded", options });
            setAnsweredKey(dependencyKey);
            const current = latest.current.values[field.name] ?? "";
            if (
              hasMovedOn &&
              current &&
              !options.some((option) => option.value === current)
            ) {
              latest.current.onChange("");
            }
          })
          .catch((failure: Error) => {
            if (!isStale) {
              setChoices({ status: "failed", problem: failure.message });
              setAnsweredKey(dependencyKey);
            }
          });
      },
      isTyping ? CHOICES_DELAY_MS : 0,
    );
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [field.name, dependencyKey, isWaiting, attempt]);

  const value = values[field.name] ?? "";
  const options = choices.status === "loaded" ? choices.options : [];
  const isListed = options.some((option) => option.value === value);

  return (
    <div className="flex flex-col gap-1.5 text-sm font-medium">
      <label htmlFor={selectId}>{field.label}</label>
      <select
        id={selectId}
        className={className}
        value={value}
        disabled={isWaiting}
        onChange={(event) => onChange(event.target.value)}
      >
        {field.required ? (
          value === "" && (
            <option value="" disabled>
              {t("namespace.choose")}
            </option>
          )
        ) : (
          <option value="">{field.placeholder || t("namespace.noChoice")}</option>
        )}
        {value !== "" && !isListed && <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {isWaiting && (
        <span className="text-xs font-normal text-muted-foreground">
          {t("namespace.choicesNeed", {
            fields: missing
              .map((name) => fields.find((other) => other.name === name)?.label ?? name)
              .join(", "),
          })}
        </span>
      )}
      {choices.status === "loading" && (
        <span className="text-xs font-normal text-muted-foreground">
          {t("namespace.loadingChoices")}
        </span>
      )}
      {choices.status === "failed" && (
        <span className="flex flex-wrap items-baseline gap-2 text-xs font-normal">
          <span role="alert" className="text-destructive">
            {choices.problem}
          </span>
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => setAttempt((count) => count + 1)}
          >
            {t("namespace.retry")}
          </button>
        </span>
      )}
      {field.hint && (
        <span className="text-xs font-normal text-muted-foreground">{field.hint}</span>
      )}
    </div>
  );
}

export default NamespaceChoiceField;
