// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  encodeText,
  sendAnswer,
  type DialogResult,
  type WidgetData,
} from "@/lib/dialogAnswer";
import {
  formAnswer,
  formPhotoProblems,
  initialFormValues,
  isFormFieldList,
  validateFormValues,
  type FormErrors,
  type FormFieldInfo,
  type FormPhotoProblems,
  type FormPhotos,
  type FormValues,
} from "@/lib/formWidget";
import {
  photoAnswer,
  photoBounds,
  photoProblem,
  type PhotoProblem,
  type TakenPhoto,
} from "@/lib/photoWidget";
import { cn } from "@/lib/utils";

import { FormWidgetComponent } from "./FormWidget";
import { PhotoWidgetComponent } from "./PhotoWidget";
import type { DialogBoxProps } from "./TestSuite";

const BASE_FONT_SIZE = 14;

interface HtmlContent {
  code_or_url?: string;
  is_raw_html?: boolean;
}

interface StepInfo {
  title: string;
  text?: string;
  image?: { base64?: string };
  html?: HtmlContent;
}

interface WidgetInfo {
  fields?: string[] | FormFieldInfo[];
  steps?: { info: StepInfo }[];
  min_photos?: number;
  max_photos?: number;
  capture_token?: string;
}

interface StepCardProps {
  dialogBox: DialogBoxProps;
  /** The case the test waits in, titling the card when the dialog has no title. */
  caseName: string;
}

/**
 * The step a test waits on, answered in place rather than in a pop-up.
 *
 * Draws the dialog's text, image or HTML, then its widget: confirmation,
 * Pass / Fail (or the test's own labels, such as Done / Not done), text,
 * number, one or several choices, a form, a sequence of pages, or photos.
 * The answer goes to the server exactly as the modal dialog sent it.
 *
 * @param {StepCardProps} props - The dialog and its case.
 * @returns {JSX.Element} The card.
 */
export function StepCard(props: Readonly<StepCardProps>): JSX.Element {
  const { t } = useTranslation();
  const { dialogBox } = props;
  const widgetType = dialogBox.widget?.type ?? "base";
  const info = (dialogBox.widget?.info ?? {}) as WidgetInfo;
  const options =
    info.fields && !isFormFieldList(info.fields) ? info.fields : [];
  const formFields =
    info.fields && isFormFieldList(info.fields) ? info.fields : [];
  const pages = info.steps ?? [];

  const [text, setText] = useState("");
  const [choice, setChoice] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [formValues, setFormValues] = useState<FormValues>(() =>
    initialFormValues(formFields),
  );
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [formPhotos, setFormPhotos] = useState<FormPhotos>({});
  const [shownFormPhotoProblems, setShownFormPhotoProblems] =
    useState<FormPhotoProblems>({});
  const [photos, setPhotos] = useState<TakenPhoto[]>([]);
  const [shownPhotoProblem, setShownPhotoProblem] =
    useState<PhotoProblem>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);
  const bounds = photoBounds(info);

  useEffect(() => {
    firstInput.current?.focus();
  }, []);

  /** What the widget answers, or null after showing why it cannot yet. */
  const widgetData = (): WidgetData | null => {
    switch (widgetType) {
      case "textinput":
        if (!text.trim()) return refuse(t("operatorDialog.fieldNotEmpty"));
        return encodeText(text);
      case "numericinput":
        if (!text.trim() || Number.isNaN(Number(text))) {
          return refuse(t("operatorDialog.numericInputError"));
        }
        return text.trim();
      case "radiobutton":
        if (!choice) return refuse(t("operatorDialog.radioButtonError"));
        return encodeText(choice);
      case "checkbox":
        if (choices.length === 0)
          return refuse(t("operatorDialog.checkboxError"));
        return JSON.stringify(choices.map(encodeText));
      case "form": {
        const errors = validateFormValues(formFields, formValues);
        const problems = formPhotoProblems(formFields, formPhotos);
        setFormErrors(errors);
        setShownFormPhotoProblems(problems);
        return Object.keys(errors).length || Object.keys(problems).length
          ? null
          : formAnswer(formFields, formValues, formPhotos);
      }
      case "photo": {
        const problem = photoProblem(photos, bounds.min);
        setShownPhotoProblem(problem);
        return problem ? null : photoAnswer(photos);
      }
      default:
        return "ok";
    }
  };

  // One setter per photo field, shaped like useState's, for the photo widget.
  const setFieldPhotos =
    (name: string): React.Dispatch<React.SetStateAction<TakenPhoto[]>> =>
    (action) =>
      setFormPhotos((current) => ({
        ...current,
        [name]:
          typeof action === "function" ? action(current[name] ?? []) : action,
      }));
  // A problem stays shown only while it still holds, as for a photo dialog.
  const liveFormPhotoProblems = Object.fromEntries(
    Object.entries(formPhotoProblems(formFields, formPhotos)).filter(
      ([name]) => shownFormPhotoProblems[name],
    ),
  );

  const refuse = (message: string): null => {
    setError(message);
    return null;
  };

  const answer = async (result: DialogResult) => {
    const data = widgetData();
    if (data === null || sending) {
      return;
    }
    setSending(true);
    try {
      await sendAnswer(result, data);
    } catch (failure) {
      console.error("Sending the answer failed:", failure);
      setSending(false);
    }
  };

  const confirmOnEnter = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && !dialogBox.pass_fail) {
      event.preventDefault();
      void answer("confirm");
    }
  };

  const fontSize = dialogBox.font_size ?? BASE_FONT_SIZE;
  const lastPage = widgetType !== "multistep" || page >= pages.length - 1;
  const [passLabel, failLabel] = dialogBox.button_text?.length
    ? dialogBox.button_text
    : [t("button.pass"), t("button.fail")];

  return (
    <div className="flex flex-col gap-4" style={{ fontSize }}>
      <h2 className="text-lg font-semibold leading-snug">
        {dialogBox.title_bar ?? props.caseName}
      </h2>

      {dialogBox.dialog_text && (
        <div className="space-y-1.5 text-muted-foreground">
          <TextLines text={dialogBox.dialog_text} />
        </div>
      )}

      {dialogBox.image?.base64 && (
        <img
          src={`data:image/png;base64,${dialogBox.image.base64}`}
          alt=""
          className="max-h-[45vh] w-full rounded-lg border object-contain"
        />
      )}
      {dialogBox.html?.code_or_url && (
        <HtmlFrame
          html={dialogBox.html}
          title={dialogBox.title_bar ?? props.caseName}
        />
      )}

      {(widgetType === "textinput" || widgetType === "numericinput") && (
        <input
          ref={firstInput}
          className="h-11 w-full rounded-md border bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          inputMode={widgetType === "numericinput" ? "decimal" : "text"}
          value={text}
          placeholder={t("operatorDialog.enterAnswer")}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          onKeyDown={confirmOnEnter}
        />
      )}

      {widgetType === "radiobutton" && (
        <div className="grid gap-2">
          {options.map((option) => (
            <OptionRow
              key={option}
              type="radio"
              label={option}
              checked={choice === option}
              onChange={() => {
                setChoice(option);
                setError(null);
              }}
            />
          ))}
        </div>
      )}

      {widgetType === "checkbox" && (
        <div className="grid gap-2">
          {options.map((option) => (
            <OptionRow
              key={option}
              type="checkbox"
              label={option}
              checked={choices.includes(option)}
              onChange={() => {
                setChoices((current) =>
                  current.includes(option)
                    ? current.filter((value) => value !== option)
                    : [...current, option],
                );
                setError(null);
              }}
            />
          ))}
        </div>
      )}

      {widgetType === "form" && (
        <FormWidgetComponent
          fields={formFields}
          values={formValues}
          errors={formErrors}
          fontSize={fontSize}
          onChange={(name, value) => {
            setFormValues((current) => ({ ...current, [name]: value }));
            setFormErrors(({ [name]: _cleared, ...rest }) => rest);
          }}
          onEnter={() => !dialogBox.pass_fail && void answer("confirm")}
          photos={formPhotos}
          setFieldPhotos={setFieldPhotos}
          photoProblems={liveFormPhotoProblems}
        />
      )}

      {widgetType === "multistep" && pages[page] && (
        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-medium">{pages[page].info.title}</h3>
            <span className="text-sm text-muted-foreground">
              {page + 1} / {pages.length}
            </span>
          </div>
          {pages[page].info.text && (
            <div className="space-y-1.5">
              <TextLines text={pages[page].info.text} />
            </div>
          )}
          {pages[page].info.image?.base64 && (
            <img
              src={`data:image/png;base64,${pages[page].info.image?.base64}`}
              alt=""
              className="max-h-[40vh] w-full rounded-md object-contain"
            />
          )}
          {pages[page].info.html?.code_or_url && (
            <HtmlFrame
              key={page}
              html={pages[page].info.html}
              title={pages[page].info.title}
            />
          )}
          <div className="flex justify-between">
            <Button
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft aria-hidden="true" />
              {t("stepPanel.previous")}
            </Button>
            {!lastPage && (
              <Button variant="outline" onClick={() => setPage(page + 1)}>
                {t("stepPanel.next")}
                <ChevronRight aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}

      {widgetType === "photo" && (
        <PhotoWidgetComponent
          photos={photos}
          setPhotos={setPhotos}
          bounds={bounds}
          problem={shownPhotoProblem && photoProblem(photos, bounds.min)}
          captureToken={info.capture_token}
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-1 flex gap-2 bg-card px-1 pt-2 pb-1">
        {dialogBox.pass_fail ? (
          <>
            <Button
              size="lg"
              className="h-12 flex-1 bg-emerald-600 text-base text-white hover:bg-emerald-700"
              disabled={sending || !lastPage}
              onClick={() => void answer("passed")}
            >
              <Check aria-hidden="true" />
              {passLabel}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 flex-1 border-destructive/50 text-base text-destructive hover:bg-destructive/10"
              disabled={sending || !lastPage}
              onClick={() => void answer("failed")}
            >
              <X aria-hidden="true" />
              {failLabel}
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            className="h-12 flex-1 text-base"
            disabled={sending || !lastPage}
            onClick={() => void answer("confirm")}
          >
            {dialogBox.button_text?.[0] ?? t("button.confirm")}
          </Button>
        )}
      </div>
    </div>
  );
}

function TextLines(props: { text: string }): JSX.Element {
  return (
    <>
      {props.text.split("\n").map((line, index) => (
        <p key={index} className={cn(!line.trim() && "h-2")}>
          {line}
        </p>
      ))}
    </>
  );
}

function HtmlFrame(props: { html: HtmlContent; title: string }): JSX.Element {
  return (
    <iframe
      title={props.title}
      className="h-[45vh] w-full rounded-lg border"
      {...(props.html.is_raw_html
        ? { srcDoc: props.html.code_or_url }
        : { src: props.html.code_or_url })}
    />
  );
}

function OptionRow(props: {
  type: "radio" | "checkbox";
  label: string;
  checked: boolean;
  onChange: () => void;
}): JSX.Element {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2",
        props.checked && "border-primary bg-primary/5",
      )}
    >
      <input
        type={props.type}
        checked={props.checked}
        onChange={props.onChange}
        className="size-4 accent-primary"
      />
      <span>{props.label}</span>
    </label>
  );
}
